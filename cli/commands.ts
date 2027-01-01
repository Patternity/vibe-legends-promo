import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { stat, open } from 'node:fs/promises'
import { parseArgs } from 'node:util'
import {
  partKey,
  partSize,
  idPattern,
  isPlatform,
  isVersion,
  maxBytes,
  objectKey,
  webKey,
  currentWeb,
  type Build,
  type Release,
  type WebBuild,
} from '../shared/model.ts'
import type { Store } from './store.ts'

export const help = `beta invite --name NAME [--expires 2030-01-01T00:00:00Z]
beta invites list | beta stats | beta revoke --id UUID
beta upload --version X.Y.Z --platform windows|linux|macos --file PATH
beta versions
beta publish --version X.Y.Z [--platforms windows,linux] [--notes TEXT] [--notes-ru TEXT]
beta web --version X.Y.Z [--file PATH]  (play in a browser, without a file return to an earlier one)
beta rollback --version X.Y.Z
beta prune --version X.Y.Z  (only an inactive KV copy)
Local by default. Set BETA_MODE=production explicitly to use Cloudflare.`
export class Usage extends Error {}
const demand: (condition: unknown, message: string) => asserts condition = (condition, message) => {
  if (!condition) throw new Usage(message)
}

async function hash(stream: AsyncIterable<Uint8Array>) {
  const h = createHash('sha256')
  for await (const part of stream) h.update(part)
  return h.digest('hex')
}
async function verify(store: Store, build: Build | WebBuild, mirror = false) {
  const { version, sha256, object_key, bytes, asset_id } = build
  demand(
    /^[a-f0-9]{64}$/.test(sha256) &&
      object_key ===
        ('platform' in build
          ? isPlatform(build.platform) && objectKey(version, build.platform, sha256)
          : webKey(version, sha256)) &&
      Number.isSafeInteger(bytes) &&
      bytes > 0 &&
      bytes <= maxBytes,
    'Invalid build record',
  )
  const obj = await store.get(object_key)
  demand(
    obj.size === bytes &&
      obj.sha === sha256 &&
      !!obj.asset_id &&
      (!asset_id || obj.asset_id === asset_id) &&
      obj.body.length === bytes &&
      createHash('sha256').update(obj.body).digest('hex') === sha256,
    'Object metadata or SHA-256 mismatch',
  )
  if (mirror) {
    for (let i = 0; i * partSize < bytes; i++) {
      const part = obj.body.subarray(i * partSize, (i + 1) * partSize)
      const copy = await store.mirror(partKey(sha256, i), part)
      demand(part.equals(copy), 'KV verification failed. Retry after a minute.')
    }
  }
  return obj.asset_id
}
async function upload(store: Store, version: string, platform?: string, file?: string) {
  demand(isPlatform(platform) && file, 'Expected platform and file')
  const [existing] = await store.query<Release>('SELECT * FROM releases WHERE version=?', version)
  demand(!existing?.published_at, 'This version is immutable. Use a new version.')
  const info = await stat(file)
  demand(info.isFile() && info.size > 0 && info.size <= maxBytes, 'Expected an archive up to 128 MiB')
  const f = await open(file)
  const magic = Buffer.alloc(4)
  try {
    await f.read(magic)
  } finally {
    await f.close()
  }
  demand(
    platform === 'linux'
      ? magic.subarray(0, 3).toString('hex') === '1f8b08'
      : magic.toString('hex') === '504b0304',
    'Expected gzip for Linux, ZIP for Windows or macOS',
  )
  const sha = await hash(createReadStream(file))
  const key = objectKey(version, platform, sha)
  await store.put(key, file)
  const asset_id = await verify(store, {
    version,
    platform,
    sha256: sha,
    object_key: key,
    bytes: info.size,
    asset_id: '',
  })
  await store.query('INSERT OR IGNORE INTO releases(version) VALUES(?)', version)
  await store.query(
    `INSERT INTO builds(version,platform,object_key,bytes,sha256,asset_id) VALUES(?,?,?,?,?,?)
    ON CONFLICT(version,platform) DO UPDATE SET object_key=excluded.object_key,bytes=excluded.bytes,
    sha256=excluded.sha256,asset_id=excluded.asset_id`,
    version,
    platform,
    key,
    info.size,
    sha,
    asset_id,
  )
  return { draft: version, platform, bytes: info.size, sha256: sha }
}

async function activate(
  store: Store,
  version: string,
  owner: string,
  rollback: boolean,
  v: Record<string, string | undefined>,
) {
  const [r] = await store.query<Release>('SELECT * FROM releases WHERE version=?', version)
  demand(
    r && !!r.published_at === rollback,
    rollback ? 'Choose a published release' : 'Choose a draft release',
  )
  const builds = await store.query<Build>('SELECT * FROM builds WHERE version=?', version)
  demand(builds.length, 'No builds')
  if (!rollback) {
    const expected = (v.platforms ?? 'windows,linux').split(',')
    demand(
      expected.length === builds.length && builds.every((b) => expected.includes(b.platform)),
      'Incomplete platform set. Default is windows,linux. Specify the exact set with --platforms.',
    )
  }
  const en = v.notes?.trim() || ''
  const ru = v['notes-ru']?.trim() || ''
  demand(en.length <= 1000 && ru.length <= 1000, 'Notes limited to 1000 characters per language')
  for (const build of builds) await verify(store, build, true)
  // Any parallel upload changes revision, including replacement on the same platform.
  const result = await store.query(
    `UPDATE releases SET activated_at=unixepoch(),published_at=COALESCE(published_at,unixepoch()),
    notes=?,notes_ru=? WHERE version=? AND revision=? AND published_at IS ${rollback ? 'NOT ' : ''}NULL
      AND EXISTS(SELECT 1 FROM delivery_lease WHERE owner=? AND expires>unixepoch()) RETURNING version`,
    rollback ? r.notes : en,
    rollback ? r.notes_ru : ru,
    version,
    r.revision,
    owner,
  )
  demand(result.length, 'Draft changed during checks. Retry.')
  return { current: version, platforms: builds.map((b) => b.platform) }
}

export async function run(store: Store, argv: string[], site: string) {
  const [cmd, ...args] = argv
  const allowed: Record<string, string[]> = {
    invite: ['name', 'expires'],
    invites: [],
    revoke: ['id'],
    stats: [],
    upload: ['version', 'platform', 'file'],
    versions: [],
    publish: ['version', 'notes', 'notes-ru', 'platforms'],
    web: ['version', 'file'],
    rollback: ['version'],
    prune: ['version'],
  }
  demand(Object.hasOwn(allowed, cmd), help)
  if (cmd === 'invites') demand(args.shift() === 'list', help)
  let v: Record<string, string | undefined>
  try {
    v = parseArgs({
      args,
      options: Object.fromEntries(allowed[cmd].map((k) => [k, { type: 'string' as const }])),
    }).values
  } catch {
    throw new Usage(help)
  }
  switch (cmd) {
    case 'invite': {
      const name = v.name?.trim()
      demand(
        name && name.length <= 100 && !/[\x00-\x1f\x7f]/.test(name),
        'Expected tester name (1–100 characters)',
      )
      let expiry: number | null = null
      if (v.expires !== undefined) {
        expiry = Date.parse(v.expires) / 1000
        demand(
          Number.isInteger(expiry) &&
            expiry > Date.now() / 1000 &&
            new Date(expiry * 1000).toISOString().replace('.000Z', 'Z') === v.expires,
          'Expected future UTC expiry YYYY-MM-DDTHH:mm:ssZ',
        )
      }
      const code = 'VL-' + randomBytes(24).toString('base64url')
      const id = randomUUID()
      const digest = createHash('sha256').update(code).digest('hex')
      await store.query(
        'INSERT INTO testers(id,name,digest,created_at,expires_at) VALUES(?,?,?,unixepoch(),?)',
        id,
        name,
        digest,
        expiry,
      )
      return { id, code, url: site + 'beta/#' + code, url_ru: site + 'ru/beta/#' + code }
    }
    case 'invites':
      return store.query(`SELECT id,name,datetime(created_at,'unixepoch') created,datetime(expires_at,'unixepoch') expires,
      CASE WHEN revoked_at IS NOT NULL THEN 'revoked' WHEN expires_at<=unixepoch() THEN 'expired' ELSE 'active' END status,
      datetime(last_used,'unixepoch') last_used,issued,started FROM testers ORDER BY created_at DESC`)
    case 'revoke': {
      demand(v.id && idPattern.test(v.id), 'Expected tester UUID')
      const rows = await store.query(
        'UPDATE testers SET revoked_at=unixepoch() WHERE id=? AND revoked_at IS NULL RETURNING id',
        v.id,
      )
      demand(rows.length, 'Unknown or revoked invitation')
      return { revoked: v.id }
    }
    case 'stats':
      return store.query(`SELECT count(*) testers,count(*) FILTER (WHERE revoked_at IS NULL AND (expires_at IS NULL OR expires_at>unixepoch())) active,
      COALESCE(sum(issued),0) links_issued,COALESCE(sum(started),0) downloads_started FROM testers`)
    case 'versions':
      return store.query(`SELECT r.version,CASE WHEN c.version IS NOT NULL THEN 'current' WHEN published_at IS NULL THEN 'draft' ELSE 'published' END status,
      datetime(published_at,'unixepoch') published,b.platform,b.bytes,b.sha256 FROM releases r LEFT JOIN current_release c USING(version)
      JOIN builds b USING(version) ORDER BY r.activated_at DESC,r.version,b.platform`)
  }
  demand(isVersion(v.version), 'Expected three version numbers X.Y.Z')
  if (cmd === 'upload') return upload(store, v.version, v.platform, v.file)
  const owner = randomUUID()
  const lease = await store.query(
    `INSERT INTO delivery_lease VALUES(1,?,unixepoch()+1800)
    ON CONFLICT(id) DO UPDATE SET owner=excluded.owner,expires=excluded.expires
    WHERE expires<=unixepoch() RETURNING owner`,
    owner,
  )
  demand(lease.length, 'Another delivery operation is running. Try later.')
  try {
    if (cmd === 'web') return await web(store, v.version, v.file)
    if (cmd === 'prune') return await prune(store, v.version, owner)
    return await activate(store, v.version, owner, cmd === 'rollback', v)
  } finally {
    await store.query('DELETE FROM delivery_lease WHERE owner=?', owner)
  }
}

// One step: there are no platforms to wait for and no notes.
async function web(store: Store, version: string, file?: string) {
  const [known] = await store.query<WebBuild>('SELECT * FROM web_builds WHERE version=?', version)
  let build = known
  if (file) {
    demand(!known, 'This version is immutable. Use a new version.')
    const info = await stat(file)
    demand(info.isFile() && info.size > 0 && info.size <= maxBytes, 'Expected a file up to 128 MiB')
    const sha256 = await hash(createReadStream(file))
    build = { version, object_key: webKey(version, sha256), bytes: info.size, sha256, asset_id: '' }
    const f = await open(file)
    const magic = Buffer.alloc(3)
    try {
      await f.read(magic)
    } finally {
      await f.close()
    }
    demand(magic.toString('hex') === '1f8b08', 'Expected gzip from web/testers.sh of the game')
    await store.put(build.object_key, file)
  }
  demand(build, 'Unknown version. Specify --file.')
  const asset_id = await verify(store, build, true)
  if (known)
    await store.query(
      `UPDATE web_builds SET activated_at=max(unixepoch(),(SELECT max(activated_at)+1 FROM web_builds)) WHERE version=?`,
      version,
    )
  else
    await store.query(
      `INSERT INTO web_builds(version,object_key,bytes,sha256,asset_id,activated_at)
      VALUES(?,?,?,?,?,max(unixepoch(),COALESCE((SELECT max(activated_at)+1 FROM web_builds),0)))`,
      version,
      build.object_key,
      build.bytes,
      build.sha256,
      asset_id,
    )
  const [now] = await store.query<WebBuild>(currentWeb)
  return { web: now.version, bytes: now.bytes, sha256: now.sha256 }
}

async function prune(store: Store, version: string, owner: string) {
  const files = await store.query<Build>(
    `SELECT b.* FROM builds b JOIN releases r USING(version)
    WHERE b.version=? AND r.published_at IS NOT NULL AND b.version<>(SELECT version FROM current_release)`,
    version,
  )
  demand(files.length, 'Only inactive published versions can be pruned')
  // Verify that rollback has a complete source before dropping any cached data.
  for (const file of files) await verify(store, file)
  const protectedHashes = await store.query<{ sha256: string }>(
    'SELECT sha256 FROM builds JOIN current_release USING(version)',
  )
  const seen = new Set(protectedHashes.map((x) => x.sha256))
  let parts = 0
  for (const file of files) {
    if (seen.has(file.sha256)) continue
    seen.add(file.sha256)
    for (let i = 0; i * partSize < file.bytes; i++) {
      const lease = await store.query(
        'SELECT id FROM delivery_lease WHERE owner=? AND expires>unixepoch()+180',
        owner,
      )
      demand(lease.length, 'Delivery lease expiring. Retry pruning.')
      await store.remove(partKey(file.sha256, i))
      parts++
    }
  }
  return { version, evicted_parts: parts }
}
