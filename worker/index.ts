import {
  codePattern,
  currentWeb,
  partKey,
  partSize,
  files,
  idPattern,
  isPlatform,
  isVersion,
  type Build,
  type Release,
  type WebBuild,
} from '../shared/model.ts'

export interface Env {
  DB: D1Database
  BUILDS: KVNamespace
  ATTEMPTS: RateLimit
  SITE_ORIGIN: string
  SIGNING_KEY: string
}
const headers = {
  'Cache-Control': 'private, no-store',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'X-Robots-Tag': 'noindex, nofollow',
}
const enc = new TextEncoder()
const hex = (bytes: ArrayBuffer) =>
  Array.from(new Uint8Array(bytes), (x) => x.toString(16).padStart(2, '0')).join('')
const error = (status: number, reason: string) => Response.json({ error: reason }, { status, headers })
const active = 'revoked_at IS NULL AND (expires_at IS NULL OR expires_at>unixepoch())'
const ttl = 120

function signingKey(env: Env) {
  if (!env.SIGNING_KEY || env.SIGNING_KEY.length < 32) throw Error('Configuration')
  return crypto.subtle.importKey(
    'raw',
    enc.encode(env.SIGNING_KEY),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify'],
  )
}

// Never parse an unbounded request, including chunked requests.
async function input(req: Request): Promise<Record<string, unknown> | null> {
  if (
    req.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase() !== 'application/json' ||
    !req.body
  )
    return null
  const reader = req.body.getReader()
  const data = new Uint8Array(512)
  let length = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      if (length + value.length > data.length) {
        await reader.cancel()
        return null
      }
      data.set(value, length)
      length += value.length
    }
    const value = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(data.subarray(0, length)))
    if (value && typeof value === 'object' && !Array.isArray(value)) return value
  } catch {
    return null
  }
  return null
}

async function content(env: Env, build: { sha256: string; bytes: number }) {
  const read = (index: number) => env.BUILDS.get(partKey(build.sha256, index), 'stream')
  const first = await read(0)
  if (!first || build.bytes <= partSize) return first
  // Stream one chunk at a time under backpressure. A short response is an error.
  const stream = new FixedLengthStream(build.bytes)
  const send = async () => {
    for (let i = 0; i * partSize < build.bytes; i++) {
      const part = i === 0 ? first : await read(i)
      if (!part) throw Error('Missing part')
      await part.pipeTo(stream.writable, { preventClose: (i + 1) * partSize < build.bytes })
    }
  }
  void send().catch(() => stream.writable.abort().catch(() => {}))
  return stream.readable
}

async function api(req: Request, env: Env, url: URL) {
  if (req.method === 'OPTIONS')
    return new Response(null, {
      status: 204,
      headers: {
        ...headers,
        'Access-Control-Allow-Methods': 'POST',
        'Access-Control-Allow-Headers': 'Content-Type',
        'Access-Control-Max-Age': '600',
      },
    })
  if (req.method !== 'POST') return error(405, 'method')
  const key = req.headers.get('CF-Connecting-IP') || 'local'
  if (!(await env.ATTEMPTS.limit({ key })).success) {
    return Response.json(
      { error: 'slow_down' },
      { status: 429, headers: { ...headers, 'Retry-After': '60' } },
    )
  }
  const link = url.pathname === '/v1/link'
  const play = url.pathname === '/v1/play'
  const body = await input(req)
  if (
    !body ||
    Object.keys(body).length !== (link ? 3 : 1) ||
    typeof body.code !== 'string' ||
    !codePattern.test(body.code)
  )
    return error(400, 'invalid')
  if (link && (!isVersion(body.version) || !isPlatform(body.platform))) return error(400, 'invalid')
  const digest = hex(await crypto.subtle.digest('SHA-256', enc.encode(body.code)))
  const db = env.DB
  const who = await db
    .prepare(`UPDATE testers SET last_used=unixepoch() WHERE digest=? AND ${active} RETURNING id`)
    .bind(digest)
    .first<{ id: string }>()
  if (!who) return error(403, 'denied')
  if (play) {
    const web = await db.prepare(currentWeb).first<WebBuild>()
    if (!web) return error(409, 'no_release')
    const body = await content(env, web)
    if (!body) return error(503, 'unavailable')
    return new Response(body, {
      headers: {
        ...headers,
        'Content-Type': 'application/octet-stream',
        'Content-Length': String(web.bytes),
      },
    })
  }
  const release = await db
    .prepare(
      'SELECT version,published_at,notes,notes_ru FROM releases JOIN current_release USING(version)',
    )
    .first<Release>()
  if (!release) return error(409, 'no_release')
  if (!link) {
    const { results } = await db
      .prepare('SELECT platform,bytes,sha256 FROM builds WHERE version=? ORDER BY platform')
      .bind(release.version)
      .all()
    // Apart from the builds: cached pages know only platforms to download.
    const web = await db.prepare(currentWeb).first<WebBuild>()
    return Response.json(
      { ...release, builds: results, web: web && { version: web.version, bytes: web.bytes } },
      { headers },
    )
  }
  if (release.version !== body.version) return error(409, 'changed')
  const id = crypto.randomUUID()
  const expires = Math.floor(Date.now() / 1000) + ttl
  const message = id + '.' + expires
  const sig = hex(await crypto.subtle.sign('HMAC', await signingKey(env), enc.encode(message)))
  // Check again inside the write so a revoke or a release switch wins a race.
  const [, insert] = await db.batch([
    db.prepare('DELETE FROM grants WHERE expires<=unixepoch()'),
    db
      .prepare(
        `INSERT INTO grants(id,tester,version,platform,expires)
      SELECT ?,testers.id,version,platform,? FROM testers CROSS JOIN builds JOIN current_release USING(version)
      WHERE testers.id=? AND ${active} AND version=? AND platform=?`,
      )
      .bind(id, expires, who.id, release.version, body.platform),
  ])
  if (!insert.meta.changes) return error(409, 'changed')
  return Response.json({ url: url.origin + '/v1/file/' + message + '.' + sig, expires }, { headers })
}

async function file(req: Request, env: Env, url: URL) {
  if (req.method !== 'GET') return error(405, 'method')
  const token = url.pathname.slice('/v1/file/'.length)
  const [id, expires, signature, ...extra] = token.split('.')
  const expired = () =>
    new Response(
      'Download unavailable. Return to Beta Access and try again.\nВернитесь в раздел беты и повторите скачивание.',
      { status: 403, headers },
    )
  if (
    extra.length ||
    !idPattern.test(id) ||
    !/^\d{10}$/.test(expires) ||
    !/^[0-9a-f]{64}$/.test(signature) ||
    Number(expires) * 1000 <= Date.now()
  )
    return expired()
  const bytes = Uint8Array.from(signature.match(/../g)!, (x) => parseInt(x, 16))
  if (
    !(await crypto.subtle.verify('HMAC', await signingKey(env), bytes, enc.encode(id + '.' + expires)))
  )
    return expired()
  const build = await env.DB.prepare(
    `SELECT builds.* FROM grants g JOIN testers t ON t.id=g.tester
    JOIN builds USING(version,platform) JOIN current_release USING(version)
    WHERE g.id=? AND expires=? AND expires>unixepoch() AND ${active}`,
  )
    .bind(id, Number(expires))
    .first<Build>()
  if (!build) return expired()
  if (!(await env.ATTEMPTS.limit({ key: 'file-' + id })).success) return error(429, 'slow_down')
  const body = await content(env, build)
  if (!body) return error(503, 'unavailable')
  await env.DB.prepare('UPDATE grants SET started=1 WHERE id=? AND started=0').bind(id).run()
  return new Response(body, {
    headers: {
      ...headers,
      'Content-Type': 'application/octet-stream',
      'Content-Length': String(build.bytes),
      'Content-Disposition': `attachment; filename="VibeLegends-${build.version}-${files[build.platform]}"`,
    },
  })
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url)
    if (url.search) return error(400, 'invalid')
    if (url.pathname.startsWith('/v1/file/')) {
      try {
        return await file(req, env, url)
      } catch {
        return error(503, 'unavailable')
      }
    }
    if (!['/v1/unlock', '/v1/link', '/v1/play'].includes(url.pathname)) return error(404, 'missing')
    if (req.headers.get('Origin') !== env.SITE_ORIGIN) return error(403, 'origin')
    let res: Response
    try {
      res = await api(req, env, url)
    } catch {
      res = error(503, 'unavailable')
    }
    res.headers.set('Access-Control-Allow-Origin', env.SITE_ORIGIN)
    res.headers.set('Vary', 'Origin')
    return res
  },
} satisfies ExportedHandler<Env>
