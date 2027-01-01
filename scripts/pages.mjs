import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const remote = 'git@github.com:Patternity/vibe-legends-promo.git'
const dir = resolve('dist/pages')
const tracked = execFileSync('git', ['ls-files', '-z', 'site/assets'], { encoding: 'utf8' }).split('\0')
const allowed = new Set([
  '.nojekyll',
  'index.html',
  'ru/index.html',
  'beta/index.html',
  'ru/beta/index.html',
  'beta/play/index.html',
  'ru/beta/play/index.html',
  ...tracked.filter((f) => f.length > 0).map((f) => f.slice(5)),
])
for (const entry of readdirSync(dir, { recursive: true, withFileTypes: true })) {
  if (entry.isDirectory()) continue
  const path = join(entry.parentPath, entry.name).slice(dir.length + 1)
  if (!entry.isFile() || !allowed.delete(path)) throw Error('Unexpected public file ' + path)
}
if (allowed.size) throw Error('Missing output files')
const temp = mkdtempSync(join(tmpdir(), 'vl-pages-'))
try {
  const git = (...args) => execFileSync('git', args, { cwd: temp, encoding: 'utf8' })
  git('init', '-b', 'gh-pages')
  git('remote', 'add', 'origin', remote)
  if (git('ls-remote', '--heads', 'origin', 'gh-pages').trim()) {
    git('fetch', '-q', '--depth=1', 'origin', 'gh-pages')
    git('reset', '--soft', 'FETCH_HEAD')
  }
  git('--work-tree=' + dir, 'add', '--all', '--force', '.')
  const tree = git('write-tree').trim()
  const parent = git('branch', '--list').trim() ? ['-p', 'HEAD'] : []
  const commit = git('commit-tree', tree, ...parent, '-m', 'Publish Vibe Legends site')
  git('push', 'origin', commit.trim() + ':refs/heads/gh-pages')
} finally {
  rmSync(temp, { recursive: true, force: true })
}
