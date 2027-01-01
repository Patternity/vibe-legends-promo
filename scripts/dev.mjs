import { randomBytes } from 'node:crypto'
import { existsSync, writeFileSync } from 'node:fs'
import { execFileSync, spawn } from 'node:child_process'
import { resolve } from 'node:path'

const wrangler = resolve('node_modules/.bin/wrangler')
process.env.WRANGLER_SEND_METRICS = 'false'
process.env.WRANGLER_HIDE_BANNER = 'true'
if (!existsSync('worker/.dev.vars'))
  writeFileSync('worker/.dev.vars', 'SIGNING_KEY=' + randomBytes(32).toString('hex') + '\n', {
    mode: 0o600,
  })
const config = ['--config', 'worker/wrangler.jsonc', '--local']
if (process.env.BETA_STATE) config.push('--persist-to', resolve(process.env.BETA_STATE, '..'))
execFileSync(wrangler, ['d1', 'migrations', 'apply', 'vibe-legends', ...config])
execFileSync(process.execPath, ['site/build.mjs', '--local'])
const worker = spawn(
  wrangler,
  [
    'dev',
    ...config,
    '--ip',
    '127.0.0.1',
    '--port',
    '8799',
    '--log-level',
    'error',
    '--show-interactive-dev-session=false',
  ],
  { stdio: 'inherit' },
)
const site = spawn(
  'python3',
  ['-m', 'http.server', '4173', '--bind', '127.0.0.1', '--directory', 'dist/local'],
  { stdio: ['ignore', 'inherit', 'ignore'] },
)
console.log('http://127.0.0.1:4173/vibe-legends-promo/')
for (const event of ['SIGINT', 'SIGTERM'])
  process.on(event, () => {
    worker.kill()
    site.kill()
  })
worker.on('exit', () => site.kill())
site.on('exit', () => worker.kill())
