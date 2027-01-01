export const files = {
  windows: 'windows-x64.zip',
  linux: 'linux-x64.tar.gz',
  macos: 'macos.zip',
} as const
export type Platform = keyof typeof files
export const isPlatform = (value: unknown): value is Platform =>
  typeof value === 'string' && Object.hasOwn(files, value)
export const isVersion = (value: unknown): value is string =>
  typeof value === 'string' && /^(?:0|[1-9]\d{0,5})(?:\.(?:0|[1-9]\d{0,5})){2}$/.test(value)
export const codePattern = /^VL-[A-Za-z0-9_-]{32}$/
export const idPattern = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/
export const partSize = 16 * 1024 ** 2
export const maxBytes = 8 * partSize
export const partKey = (sha: string, index: number) => `vl1-${sha}-${index}`
export interface Build {
  version: string
  platform: Platform
  object_key: string
  bytes: number
  sha256: string
  asset_id: string
}
export function objectKey(version: string, platform: Platform, sha256: string) {
  return `builds/${version}/${sha256}/${files[platform]}`
}
// The game for browsers is one file, see web/testers.py of the game.
export const webKey = (version: string, sha256: string) => `builds/${version}/${sha256}/web.gz`
export const currentWeb = 'SELECT * FROM web_builds ORDER BY activated_at DESC,rowid DESC LIMIT 1'
export type WebBuild = Omit<Build, 'platform'>
export interface Release {
  version: string
  published_at: number | null
  revision: number
  notes: string
  notes_ru: string
}
