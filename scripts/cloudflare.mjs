import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import { resolve } from 'node:path'

const filename = 'worker/wrangler.production.json'
const local = JSON.parse(readFileSync('worker/wrangler.jsonc', 'utf8'))
const wrangler = (...args) =>
  execFileSync(resolve('node_modules/.bin/wrangler'), args, {
    encoding: 'utf8',
    env: { ...process.env, WRANGLER_HIDE_BANNER: 'true', WRANGLER_SEND_METRICS: 'false' },
  })
if (process.argv[2] === 'init') {
  const accounts = JSON.parse(wrangler('whoami', '--json')).accounts
  const account = process.env.CLOUDFLARE_ACCOUNT_ID || (accounts.length === 1 && accounts[0].id)
  if (!account) throw Error('Set CLOUDFLARE_ACCOUNT_ID')
  const token = process.env.CLOUDFLARE_API_TOKEN || JSON.parse(wrangler('auth', 'token', '--json')).token
  async function cf(path, body) {
    const res = await fetch('https://api.cloudflare.com/client/v4/accounts/' + account + '/' + path, {
      method: body ? 'POST' : 'GET',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
      redirect: 'error',
    })
    const data = await res.json()
    if (!data.success) throw Error('Cloudflare ' + path + ' ' + res.status)
    return data.result
  }
  const name = local.d1_databases[0].database_name
  const title = name + '-delivery'
  const db =
    (await cf('d1/database')).find((d) => d.name === name) || (await cf('d1/database', { name }))
  const kv =
    (await cf('storage/kv/namespaces')).find((n) => n.title === title) ||
    (await cf('storage/kv/namespaces', { title }))
  const { subdomain } = await cf('workers/subdomain')
  if (!db.uuid || !kv.id || !subdomain) throw Error('Check D1, KV and workers.dev')
  local.account_id = account
  local.d1_databases[0].database_id = db.uuid
  local.kv_namespaces[0].id = kv.id
  local.vars.SITE_ORIGIN = 'https://patternity.dev'
  writeFileSync(filename, JSON.stringify(local, null, 2) + '\n', { mode: 0o600 })
  console.log(
    'Set BETA_API to https://' +
      local.name +
      '.' +
      subdomain +
      '.workers.dev if different from site/build.mjs',
  )
  console.log('Configured D1, KV and Worker. Production IDs stay on this machine.')
} else if (process.argv[2] === 'deploy') {
  if (!existsSync(filename)) throw Error('Run npm run cloud:init')
  console.log(
    wrangler(
      'd1',
      'migrations',
      'apply',
      local.d1_databases[0].database_name,
      '--remote',
      '--config',
      filename,
    ),
  )
  console.log(wrangler('deploy', '--config', filename))
  const secrets = JSON.parse(wrangler('secret', 'list', '--config', filename, '--format', 'json'))
  if (!secrets.some((s) => s.name === 'SIGNING_KEY')) {
    const input = randomBytes(32).toString('hex')
    execFileSync(
      resolve('node_modules/.bin/wrangler'),
      ['secret', 'put', 'SIGNING_KEY', '--config', filename],
      { input },
    )
  }
} else throw Error('Use init or deploy')
