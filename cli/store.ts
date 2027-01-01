import { execFileSync } from 'node:child_process'
import { copyFile, mkdir, readFile } from 'node:fs/promises'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { github } from './github.ts'
import type { Env } from '../worker/index.ts'

type Param = string | number | null
export interface Store {
  query<T>(sql: string, ...params: Param[]): Promise<T[]>
  put(key: string, file: string): Promise<void>
  get(key: string): Promise<{ size: number; asset_id: string; sha: string; body: Buffer }>
  mirror(key: string, part: Buffer): Promise<Buffer>
  remove(key: string): Promise<void>
  close(): Promise<void>
}
const root = fileURLToPath(new URL('../', import.meta.url))
export async function local(): Promise<Store> {
  process.env.WRANGLER_LOG ??= 'error'
  const { getPlatformProxy } = await import('wrangler')
  const path = process.env.BETA_STATE || join(root, 'worker/.wrangler/state/v3')
  const proxy = await getPlatformProxy<Env>({
    configPath: join(root, 'worker/wrangler.jsonc'),
    remoteBindings: false,
    persist: { path },
  })
  const { DB, BUILDS } = proxy.env
  return {
    async query<T>(sql: string, ...params: Param[]) {
      return (
        await DB.prepare(sql)
          .bind(...params)
          .all<T>()
      ).results
    },
    async put(key, file) {
      const target = join(path, 'archive', key)
      await mkdir(dirname(target), { recursive: true })
      await copyFile(file, target)
    },
    async get(key) {
      const body = await readFile(join(path, 'archive', key))
      const sha = key.split('/')[2]
      return { size: body.length, asset_id: sha, sha, body }
    },
    async mirror(key, part) {
      await BUILDS.put(key, part)
      return Buffer.from((await BUILDS.get(key, 'arrayBuffer'))!)
    },
    remove: (key) => BUILDS.delete(key),
    close: proxy.dispose,
  }
}
export function remote(): Store {
  const config = JSON.parse(readFileSync(join(root, 'worker/wrangler.production.json'), 'utf8'))
  const account = config.account_id,
    db = config.d1_databases[0].database_id,
    kv = config.kv_namespaces[0].id
  if (![account, kv].every((x) => /^[a-f0-9]{32}$/.test(x)) || !/^[a-f0-9-]{36}$/.test(db))
    throw Error('Invalid Cloudflare IDs')
  const token =
    process.env.BETA_CF_TOKEN ||
    JSON.parse(
      execFileSync(join(root, 'node_modules/.bin/wrangler'), ['auth', 'token', '--json'], {
        encoding: 'utf8',
        env: { ...process.env, WRANGLER_HIDE_BANNER: 'true', WRANGLER_SEND_METRICS: 'false' },
      }),
    ).token
  const cf = async (path: string, method: string, body?: string | Buffer) => {
    const res = await fetch('https://api.cloudflare.com/client/v4/accounts/' + account + '/' + path, {
      method,
      redirect: 'error',
      headers: {
        Authorization: 'Bearer ' + token,
        'Content-Type': typeof body === 'string' ? 'application/json' : 'application/octet-stream',
      },
      body: typeof body === 'string' || !body ? body : new Uint8Array(body),
      signal: AbortSignal.timeout(120000),
    })
    if (!res.ok) throw Error('Cloudflare ' + res.status)
    return res
  }
  return {
    ...github,
    async query<T>(sql: string, ...params: Param[]) {
      const response = await cf('d1/database/' + db + '/query', 'POST', JSON.stringify({ sql, params }))
      const data = (await response.json()) as {
        success: boolean
        result?: { success: boolean; results: T[] }[]
      }
      if (!data.success || !data.result?.[0]?.success) throw Error('D1 query failed')
      return data.result[0].results
    },
    async mirror(key, part) {
      const path = 'storage/kv/namespaces/' + kv + '/values/' + key
      const result = (await (await cf(path, 'PUT', part)).json()) as { success: boolean }
      if (!result.success) throw Error('KV write failed')
      return Buffer.from(await (await cf(path, 'GET')).arrayBuffer())
    },
    async remove(key) {
      await cf('storage/kv/namespaces/' + kv + '/values/' + key, 'DELETE')
    },
    async close() {},
  }
}
