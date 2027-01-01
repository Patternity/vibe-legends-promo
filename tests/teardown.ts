import { rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname } from 'node:path'

export default function cleanTestState() {
  const path = process.env.BETA_STATE
  if (!path || basename(path) !== 'v3') return
  const root = dirname(path)
  if (dirname(root) === tmpdir() && /^vl-ui-[a-zA-Z0-9]{6}$/.test(basename(root)))
    rmSync(root, { recursive: true, force: true })
}
