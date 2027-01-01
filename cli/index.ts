import { help, run, Usage } from './commands.ts'
import { local, remote } from './store.ts'

async function main() {
  const args = process.argv.slice(2)
  if (!args.length || args[0] === '--help') return console.log(help)
  const mode = process.env.BETA_MODE ?? 'local'
  if (!['local', 'production'].includes(mode)) throw new Usage('Invalid BETA_MODE')
  const prod = mode === 'production'
  const site = (prod ? 'https://patternity.dev' : 'http://127.0.0.1:4173') + '/vibe-legends-promo/'
  const store = prod ? remote() : await local()
  try {
    const result = await run(store, args, site)
    console.log(JSON.stringify(result, null, 2))
  } finally {
    await store.close()
  }
}

main().catch((e) => {
  console.error(
    e instanceof Usage || /^Missing [A-Z_]+$/.test(e?.message)
      ? e.message
      : 'Operation failed. Check file, credentials, migrations, GitHub, KV and network.',
  )
  process.exitCode = 1
})
