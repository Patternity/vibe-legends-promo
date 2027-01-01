import { test, expect } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { createHash, randomBytes } from 'node:crypto'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
const cli = (...args: string[]) => JSON.parse(execFileSync('./cli/beta', args, { encoding: 'utf8' }))
test('locales, animation, small screens and clips', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  for (const path of ['./', 'ru/', 'beta/', 'ru/beta/']) {
    await page.goto(path)
    const lang = path.startsWith('ru/') ? 'ru' : 'en'
    const image = new URL(`assets/og-${lang}.jpg`, 'https://patternity.dev/vibe-legends-promo/')
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', image.href)
    await expect(page.locator('meta[name="twitter:image"]')).toHaveAttribute('content', image.href)
    await expect(page.locator('meta[property="og:url"]')).toHaveAttribute(
      'content',
      new URL(path, 'https://patternity.dev/vibe-legends-promo/').href,
    )
    const size = await page.evaluate(async (src) => {
      const cover = new Image()
      cover.src = src
      await cover.decode()
      return [cover.naturalWidth, cover.naturalHeight]
    }, image.pathname)
    expect(size).toEqual([1200, 630])
    await page.evaluate(() => document.fonts.ready)
    for (const width of [320, 375, 430, 768, 820, 1024, 1440]) {
      await page.setViewportSize({ width, height: 800 })
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
    }
  }
  await page.goto('ru/')
  await expect(page.locator('#ebiks')).toBeVisible()
  await page.locator('#ebiks').click()
  await expect(page.locator('#ebiks')).toHaveText('Разбудить')
  await page.locator('.quiet').click()
  await expect
    .poll(() => page.locator('video').evaluate((v) => (v as HTMLVideoElement).currentTime))
    .toBeGreaterThan(0)
  await page.locator('.thumbs button').last().click()
  await expect(page.locator('video')).toHaveAttribute('poster', /room.jpg/)
  await page.locator('.toggle').click()
  await expect
    .poll(() => page.locator('video').evaluate((v) => (v as HTMLVideoElement).currentTime))
    .toBeGreaterThan(0)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(page.locator('#ebiks')).toBeHidden()
  expect(errors).toEqual([])
})

test('real Worker and CLI, fragment invitation, multi-part download, manual unlock, revocation', async ({
  page,
}) => {
  const path = join(process.env.BETA_STATE!, 'sample.gz')
  mkdirSync(process.env.BETA_STATE!, { recursive: true })
  const bytes = gzipSync(randomBytes(17 * 1024 * 1024))
  writeFileSync(path, bytes)
  cli('upload', '--version', '0.3.1', '--platform', 'linux', '--file', path)
  cli(
    'publish',
    '--version',
    '0.3.1',
    '--platforms',
    'linux',
    '--notes',
    'New test',
    '--notes-ru',
    'Проверка',
  )
  const { code, id } = cli('invite', '--name', 'browser')
  let leaked = false
  page.on('request', (req) => {
    if (req.url().includes(code)) leaked = true
  })
  await page.goto('beta/#' + code)
  await expect(page.locator('#breaks')).toBeVisible()
  await expect(page.locator('#version')).toHaveText('Vibe Legends 0.3.1')
  expect(new URL(page.url()).hash).toBe('')
  const saved = page.waitForEvent('download', { timeout: 15000 })
  await page.locator('#download').click()
  const download = await saved
  expect(download.suggestedFilename()).toBe('VibeLegends-0.3.1-linux-x64.tar.gz')
  const digest = (data: Buffer) => createHash('sha256').update(data).digest('hex')
  expect(digest(readFileSync(await download.path()))).toBe(digest(bytes))
  expect(leaked).toBe(false)
  const [stats] = cli('stats')
  expect(stats.downloads_started).toBe(1)
  await page.goto('ru/beta/')
  await page.locator('#code').fill(code)
  await page.locator('#unlock button').click()
  await expect(page.locator('#notes')).toHaveText('Проверка')
  cli('revoke', '--id', id)
  await page.locator('#download').click()
  await expect(page.locator('#status')).toContainText('отозван')
  await page.route('**/v1/unlock', (r) => r.abort())
  await page.locator('#code').fill(code)
  await page.locator('#unlock button').click()
  await expect(page.locator('#status')).toContainText('интернет')
})
