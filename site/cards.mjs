import { readFileSync } from 'node:fs'
import { chromium } from 'playwright'
import { logo, stage } from './art.mjs'

const words = JSON.parse(readFileSync('site/words.json', 'utf8'))
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome' })
try {
  const page = await browser.newPage({
    viewport: { width: 1200, height: 630 },
    reducedMotion: 'reduce',
  })
  // Use the site's own fonts, poster background and character art at a fixed size.
  await page.goto(new URL('assets/site.css', import.meta.url).href)
  for (const [lang, text] of Object.entries(words)) {
    await page.setContent(`<!doctype html>
      <html lang="${lang}">
      <meta charset="utf-8">
      <link rel="stylesheet" href="site.css">
      <style>
        .poster { height: 630px; display: flex; align-items: center }
        .say { width: 520px; margin-left: 52px }
        .stage { position: absolute; width: 650px; right: 0; margin: 0 }
        h1 span { font-size: 30px }
        p { font: 700 31px/1.2 Rubik; margin: 48px 0 0 8px; text-wrap: balance }
        .brand { margin: 0 0 24px 8px; font-size: 24px }
      </style>
      <div class="poster">
        <div class="say">
          <div class="brand"><img width="44" src="hat.svg" alt="">Patternity</div>
          <h1>${logo}<span>${text.tagline}</span></h1>
          <p>${text.genre}</p>
        </div>
        ${stage.replaceAll('ASSETS/', '')}
      </div></html>`)
    await page.evaluate(async () => {
      await document.fonts.ready
      await Promise.all([...document.images].map((image) => image.decode()))
    })
    await page.screenshot({ path: `site/assets/og-${lang}.jpg`, quality: 94 })
  }
} finally {
  await browser.close()
}
