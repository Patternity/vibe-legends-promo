import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { maxBytes } from '../shared/model.ts'

// No remote or repository name is ever accepted from a build or a CLI argument.
const repo = 'Patternity/vibe-legends-beta'
const env = { ...process.env, GH_HOST: 'github.com', GH_PROMPT_DISABLED: '1', GH_DEBUG: '' }
async function gh(...args: string[]) {
  const { stdout } = await promisify(execFile)('gh', args, {
    env,
    encoding: 'buffer',
    maxBuffer: maxBytes + 1024,
  })
  return stdout
}
async function draft(key: string, create: boolean) {
  const [, version, sha, filename] = key.split('/')
  const tag = 'beta-' + version
  const name = sha + '-' + filename
  const info = JSON.parse((await gh('api', 'repos/' + repo)).toString())
  if (info.private !== true || info.full_name !== repo) throw Error('Private beta archive required')
  const view = async () =>
    JSON.parse(
      (
        await gh('release', 'view', tag, '--repo', repo, '--json', 'databaseId,isDraft,tagName')
      ).toString(),
    )
  let release
  try {
    release = await view()
  } catch (e) {
    if (!create) throw e
    await gh(
      'release',
      'create',
      tag,
      '--repo',
      repo,
      '--draft',
      '--title',
      tag,
      '--notes',
      'Private build archive. Keep as draft.',
    )
    release = await view()
  }
  if (release.tagName !== tag || !release.isDraft) throw Error('Expected private draft')
  const path = 'repos/' + repo + '/releases/' + release.databaseId + '/assets'
  const assets = JSON.parse((await gh('api', path + '?per_page=100')).toString()) as {
    name: string
    id: number
    size: number
    digest: string
    state: string
  }[]
  return { asset: assets.find((a) => a.name === name), path, name }
}
export const github = {
  async put(key: string, file: string) {
    const { asset, path, name } = await draft(key, true)
    if (!asset) {
      await gh(
        'api',
        'https://uploads.github.com/' + path + '?name=' + encodeURIComponent(name),
        '-X',
        'POST',
        '-H',
        'Content-Type: application/octet-stream',
        '--input',
        file,
        '--silent',
      )
    }
  },
  async get(key: string) {
    const { asset } = await draft(key, false)
    if (!asset || asset.state !== 'uploaded' || asset.size > maxBytes)
      throw Error('Missing GitHub asset')
    const body = await gh(
      'api',
      'repos/' + repo + '/releases/assets/' + asset.id,
      '-H',
      'Accept: application/octet-stream',
    )
    return {
      size: asset.size,
      asset_id: String(asset.id),
      sha: asset.digest.replace(/^sha256:/, ''),
      body,
    }
  },
}
