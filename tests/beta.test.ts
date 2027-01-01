import test from 'node:test'
import assert from 'node:assert/strict'
import { readdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { gzipSync } from 'node:zlib'
import { join } from 'node:path'
import { randomBytes } from 'node:crypto'
import { getPlatformProxy } from 'wrangler'
import { local } from '../cli/store.ts'
import { run } from '../cli/commands.ts'
import worker, { type Env } from '../worker/index.ts'

test('D1 + KV, from a private invite through rollback and revocation', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'vl-api-'))
  process.env.BETA_STATE = dir
  const configPath = 'worker/wrangler.jsonc'
  const proxy = await getPlatformProxy<Env>({
    configPath,
    persist: { path: dir },
    remoteBindings: false,
  })
  t.after(async () => {
    await proxy.dispose()
    await rm(dir, { recursive: true, force: true })
  })
  const env = proxy.env
  for (const filename of (await readdir('worker/migrations')).filter((f) => f.endsWith('.sql')).sort()) {
    const migration = await readFile('worker/migrations/' + filename, 'utf8')
    const statements = migration
      .replace(/^--.*$/gm, '')
      .trim()
      .split(/;\s*\n(?=CREATE)/)
    await env.DB.batch(statements.map((s) => env.DB.prepare(s)))
  }
  const store = await local()
  t.after(() => store.close())
  const cli = (...args: string[]) =>
    run(store, args, 'https://patternity.dev/vibe-legends-promo/') as Promise<any>
  const origin = env.SITE_ORIGIN
  const post = async (path: string, data: unknown, site = origin, limit = true) => {
    const req = new Request('https://api.example/v1/' + path, {
      method: 'POST',
      headers: { Origin: site, 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    })
    return worker.fetch(req, {
      ...env,
      DB: env.DB,
      BUILDS: env.BUILDS,
      SITE_ORIGIN: origin,
      SIGNING_KEY: secret,
      ATTEMPTS: { limit: async () => ({ success: limit }) },
    })
  }
  const secret = randomBytes(32).toString('hex')
  const get = (url: string) =>
    worker.fetch(new Request(url), { ...env, SIGNING_KEY: secret, DB: env.DB, BUILDS: env.BUILDS })
  const { code, id } = await cli('invite', '--name', 'Guest')
  const unlock = () => post('unlock', { code })
  const link = (version = '0.3.0') => post('link', { code, platform: 'linux', version })
  assert.equal((await unlock()).status, 409)
  assert.equal((await post('unlock', { code }, 'https://elsewhere.test')).status, 403)
  assert.equal((await post('unlock', { code }, origin, false)).status, 429)
  assert.equal((await post('unlock', { code: 'VL-' + 'x'.repeat(32) })).status, 403)
  for (const body of [{ code, extra: 1 }, { code: 'x'.repeat(513) }, { code: 5 }, {}])
    assert.equal((await post('unlock', body)).status, 400)
  for (const platform of ['mac', '__proto__', ['windows']])
    assert.equal((await post('link', { code, version: '0.3.0', platform })).status, 400)
  await assert.rejects(cli('invite', '--name', 'Guest', '--expires', '2021-01-01T00:00:00Z'))
  const file = join(dir, 'fixture.gz')
  const upload = (version: string) =>
    cli('upload', '--version', version, '--platform', 'linux', '--file', file)
  const publish = (version: string) =>
    cli('publish', '--version', version, '--platforms', 'linux', '--notes', 'Fixture')
  const old = gzipSync('original')
  await writeFile(file, old)
  await upload('0.3.0')
  await assert.rejects(cli('publish', '--version', '0.3.0'), /platform/)
  await assert.rejects(cli('rollback', '--version', '0.3.0'))
  assert.equal((await unlock()).status, 409)
  await publish('0.3.0')
  const res = await unlock()
  assert.equal(res.headers.get('Access-Control-Allow-Origin'), origin)
  const manifest = (await res.json()) as any
  assert.equal(manifest.builds[0].bytes, old.length)
  assert.equal(manifest.notes, 'Fixture')
  assert.equal(manifest.builds[0].object_key, undefined)
  await assert.rejects(upload('0.3.0'), /immutable/)
  const { url } = (await (await link()).json()) as any
  assert.ok(!url.includes(code))
  assert.equal((await get(url + 'x')).status, 403)
  const forged = url.slice(0, -1) + (url.endsWith('0') ? '1' : '0')
  assert.equal((await get(forged)).status, 403)
  assert.equal((await get(url.replace(/\.\d{10}\./, '.1000000000.'))).status, 403)
  assert.equal((await cli('stats'))[0].downloads_started, 0)
  for (let i = 0; i < 2; i++) assert.deepEqual(Buffer.from(await (await get(url)).arrayBuffer()), old)
  const [stats] = await cli('stats')
  assert.equal(stats.links_issued, 1)
  assert.equal(stats.downloads_started, 1)
  await writeFile(file, gzipSync('new'))
  await upload('0.3.1')
  await store.query("UPDATE builds SET asset_id='bad' WHERE version='0.3.1'")
  await assert.rejects(publish('0.3.1'), /mismatch/)
  assert.equal(((await (await unlock()).json()) as any).version, '0.3.0')
  await upload('0.3.1')
  const [draft] = await store.query<{ object_key: string }>(
    "SELECT object_key FROM builds WHERE version='0.3.1'",
  )
  const archived = join(dir, 'archive', draft.object_key)
  const changed = await readFile(archived)
  changed[changed.length - 1] ^= 1
  await writeFile(archived, changed)
  await assert.rejects(publish('0.3.1'), /mismatch/)
  await upload('0.3.1')
  const mirror = store.mirror
  store.mirror = async () => Buffer.from('bad mirror')
  await assert.rejects(publish('0.3.1'), /KV verification/)
  store.mirror = mirror
  assert.equal(((await (await unlock()).json()) as any).version, '0.3.0')
  await publish('0.3.1')
  assert.equal((await get(url)).status, 403)
  assert.equal((await link()).status, 409)
  await assert.rejects(cli('prune', '--version', '0.3.1'), /inactive/)
  assert.equal((await cli('prune', '--version', '0.3.0')).evicted_parts, 1)
  await store.query("INSERT INTO delivery_lease VALUES(1,'other',unixepoch()+60)")
  await assert.rejects(cli('rollback', '--version', '0.3.0'), /Another delivery/)
  await store.query('DELETE FROM delivery_lease')
  await cli('rollback', '--version', '0.3.0')
  const rolled = (await (await link()).json()) as { url: string }
  assert.deepEqual(Buffer.from(await (await get(rolled.url)).arrayBuffer()), old)
  assert.equal(((await (await unlock()).json()) as any).version, '0.3.0')
  const play = () => post('play', { code })
  assert.equal((await play()).status, 409)
  assert.equal(((await (await unlock()).json()) as any).web, null)
  const web = (version: string, ...more: string[]) => cli('web', '--version', version, ...more)
  await assert.rejects(web('0.3.5'), /Unknown version/)
  await writeFile(file, 'plain')
  await assert.rejects(web('0.3.5', '--file', file), /gzip/)
  const games = [gzipSync('first game'), gzipSync('second game')]
  for (const [i, version] of ['0.3.5', '0.3.6'].entries()) {
    await writeFile(file, games[i])
    assert.equal((await web(version, '--file', file)).web, version)
    const answer = await play()
    assert.equal(answer.headers.get('Access-Control-Allow-Origin'), origin)
    assert.equal(answer.headers.get('Cache-Control'), 'private, no-store')
    assert.ok(games[i].equals(Buffer.from(await answer.arrayBuffer())))
  }
  await assert.rejects(web('0.3.6', '--file', file), /immutable/)
  assert.equal((await web('0.3.5')).web, '0.3.5')
  const both = (await (await unlock()).json()) as any
  assert.deepEqual(both.web, { version: '0.3.5', bytes: games[0].length })
  assert.equal(both.version, '0.3.0')
  assert.equal((await post('play', { code }, 'https://elsewhere.test')).status, 403)
  assert.equal((await post('play', { code: 'VL-' + 'x'.repeat(32) })).status, 403)
  await store.query('UPDATE testers SET expires_at=1')
  assert.equal((await play()).status, 403)
  assert.equal((await unlock()).status, 403)
  await store.query('UPDATE testers SET expires_at=NULL')
  await cli('revoke', '--id', id)
  assert.equal((await link()).status, 403)
  assert.equal((await get(url)).status, 403)
  assert.equal((await cli('invites', 'list'))[0].status, 'revoked')
})
