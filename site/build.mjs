import { readFileSync, writeFileSync, mkdirSync, cpSync, rmSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { logo, stage, icon } from './art.mjs'

const words = JSON.parse(readFileSync('site/words.json', 'utf8'))
const base = 'https://patternity.dev/vibe-legends-promo/'
const local = process.argv.includes('--local')
const api = local
  ? 'http://127.0.0.1:8799'
  : process.env.BETA_API || 'https://vibe-legends-beta.lexxxell007.workers.dev'
if (!local && !/^https:\/\/[a-z\d-]+\.[a-z\d-]+\.workers\.dev$/.test(api))
  throw Error('Invalid BETA_API')
const out = local ? 'dist/local/vibe-legends-promo/' : 'dist/pages/'
rmSync(out, { force: true, recursive: true })
cpSync('site/assets', out + 'assets', { recursive: true })
writeFileSync(out + '.nojekyll', '')
const fingerprint = (name) =>
  name +
  '?' +
  createHash('sha256')
    .update(readFileSync('site/assets/' + name))
    .digest('hex')
    .slice(0, 10)
const clips = ['minigun-monday', 'bongo-mango', 'shaker-vinyl', 'room']
for (const lang of ['en', 'ru'])
  for (const beta of [false, true]) {
    const w = words[lang]
    const ru = lang === 'ru'
    const home = ru ? 'ru/' : ''
    const path = home + (beta ? 'beta/' : '')
    const up = (ru ? '../' : '') + (beta ? '../' : '')
    const a = up + 'assets/'
    const other = up + (ru ? '' : 'ru/') + (beta ? 'beta/' : '')
    const original = 'https://patternity.dev/rusta-rampage-promo/' + home
    const free = `<a href="${original}" class="free">${w.free} ${icon('arrow')}</a>`
    const key = `<a href="beta/" class="button">${icon('lock')}${w.beta}</a>`
    const header = `<header class="top wrap">
    <a class="brand" href="${beta ? '../' : 'https://patternity.dev/'}"><img width="40" height="32" src="${a}hat.svg" alt="">${beta ? 'Vibe Legends' : 'Patternity'}</a>
    ${beta ? `<a class="back" href="../">${icon('back')}${w.back}</a>` : `<nav><a href="#game">${w.game}</a><a href="#legends">${w.crew}</a><a href="#news">${w.news}</a></nav>${free}`}
    <div class="langs"><a href="${ru ? other : './'}" lang="en" ${ru ? '' : 'aria-current="page"'}>EN</a><a href="${ru ? './' : other}" lang="ru" ${ru ? 'aria-current="page"' : ''}>RU</a></div>
  </header>`
    const promo = `<div class="poster">${header}
    <section class="hero wrap" id="main">
      <div class="say">
        <h1>${logo}<span>Bad Vibes Must Chill</span></h1>
        <p class="intro">${w.intro}</p>
        <div class="actions">${key}<a class="button quiet" href="#game">${icon('play')}${w.watch}</a></div>
      </div>
      ${stage.replaceAll('ASSETS', a)}
    </section>
  </div>
  <section id="game" class="band cream"><div class="wrap split">
    <div class="copy"><p class="kicker">${w.kicker}</p><h2>${w.title}</h2><p>${w.about}</p><p>${w.plan}</p></div>
    <div class="media">
      <div class="film"><video width="960" height="540" muted playsinline preload="none" poster="${a}video/${clips[0]}.jpg" src="${a}video/${clips[0]}.mp4" aria-label="${w.scenes[0]}"></video><button class="toggle" aria-label="${w.clip}">${icon('play')}</button></div>
      <div class="thumbs">${clips.map((name, i) => `<button data-clip="${a}video/${name}" aria-pressed="${!i}" aria-label="${w.scenes[i]}"><img loading="lazy" src="${a}video/${name}.jpg" alt=""></button>`).join('')}</div>
      <p class="caption">${w.label} · <span>${w.scenes[0]}</span></p>
    </div>
  </div></section>
  <section id="legends" class="band purple"><div class="wrap">
    <p class="kicker">${w.characters}</p><h2>${w.cast}</h2><p>${w.future}</p>
    <ul class="roster">${['rusta', 'cargo', 'alarm', 'monday'].map((name, i) => `<li><img src="${a}${name}.svg" loading="lazy" alt=""><h3>${w.bios[i][0]}</h3><p>${w.bios[i][1]}</p></li>`).join('')}</ul>
  </div></section>
  <section id="news" class="band gold"><div class="wrap split">
    <img class="radio" src="${a}radio.svg" loading="lazy" alt="">
    <div class="copy"><p class="kicker">${w.dev}</p><h2>${w.worlds}</h2><p>${w.worldtext}</p></div>
  </div></section>
  <section class="band closing"><div class="wrap"><h2>${w.original}</h2><p>${w.origtext}</p><div class="actions">${free}${key}</div></div></section>`
    const access = `<div class="poster access">${header}<section class="wrap gate" id="main">
    <div class="ticket">
      <p class="kicker">Vibe Legends</p><h1>${w.beta}</h1>
      <form id="unlock" autocomplete="off">
        <p>${w.betaIntro}</p>
        <label for="code">${w.code}</label>
        <input id="code" type="text" spellcheck="false" autocapitalize="off" autocomplete="off" maxlength="64" required placeholder="VL-…">
        <button class="button" type="submit">${icon('lock')}${w.unlock}</button>
      </form>
      <div id="build" hidden>
        <h3 id="version"></h3><p id="published"></p>
        <label for="platform">${w.platform}</label>
        <select id="platform"></select>
        <h3>${w.notes}</h3><p id="notes"></p>
        <details><summary>SHA-256</summary><code id="digest"></code></details>
        <button id="download" class="button">${icon('download')}${w.download} <span></span></button>
        <div id="web" hidden>
          <button id="play" class="button">${icon('play')}${w.playHere} <span></span></button>
          <p>${w.playNote}</p>
        </div>
        <button id="reset" class="plain">${w.another}</button>
      </div>
      <p id="breaks">${w.betaBreaks}</p>
      <p id="status" role="status" aria-live="polite"></p>
      <noscript>${w.js}</noscript>
    </div>
    ${stage.replaceAll('ASSETS', a)}
  </section></div>`
    const title = 'Vibe Legends · ' + (beta ? w.beta : 'Bad Vibes Must Chill')
    const description = beta ? w.betaIntro : w.desc
    const cover = base + 'assets/og-' + lang + '.jpg'
    const alt = ru
      ? 'Vibe Legends. Руста и Карго с бластерами у колонок.'
      : 'Vibe Legends. Rusta and Cargo with blasters in front of speakers.'
    const html = `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="no-referrer">
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; connect-src 'self' ${api}; object-src 'none'; base-uri 'none'; form-action 'none'">
<meta name="theme-color" content="#31134f">
<title>${title}</title>
<meta name="description" content="${description}">
<link rel="canonical" href="${base + path}">
<link rel="alternate" hreflang="en" href="${base}${beta ? 'beta/' : ''}">
<link rel="alternate" hreflang="ru" href="${base}ru/${beta ? 'beta/' : ''}">
<link rel="alternate" hreflang="x-default" href="${base}${beta ? 'beta/' : ''}">
<meta property="og:type" content="website">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${description}">
<meta property="og:url" content="${base + path}">
<meta property="og:site_name" content="Vibe Legends">
<meta property="og:locale" content="${ru ? 'ru_RU' : 'en_US'}">
<meta property="og:locale:alternate" content="${ru ? 'en_US' : 'ru_RU'}">
<meta property="og:image" content="${cover}">
<meta property="og:image:type" content="image/jpeg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${alt}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${title}">
<meta name="twitter:description" content="${description}">
<meta name="twitter:image" content="${cover}">
<meta name="twitter:image:alt" content="${alt}">
${beta ? `<meta name="robots" content="noindex,nofollow"><script src="${a + fingerprint('beta.js')}" data-api="${api}"></script>` : ''}
<link rel="icon" href="${a}hat.svg">
<link rel="stylesheet" href="${a + fingerprint('site.css')}">
</head>
<body>
<a class="skip" href="#main">${w.skip}</a>
<main>${beta ? access : promo}</main>
<footer><div class="wrap"><a href="https://patternity.dev/">© Patternity</a>
${beta ? free : `<div><a href="https://ebiks.day/">${w.ebiks}</a> · <button class="plain" id="ebiks" data-sleep="${w.sleep}" data-wake="${w.wake}" hidden></button></div>`}</div></footer>
${beta ? `<script type="application/json" id="messages">${JSON.stringify(w).replaceAll('<', '\\u003c')}</script>` : `<script src="${a + fingerprint('site.js')}"></script><script type="module" src="${a + fingerprint('ebiks.js')}"></script>`}
</body></html>`
    mkdirSync(out + path, { recursive: true })
    writeFileSync(out + path + 'index.html', html)
    if (!beta) continue
    // Nothing of the game is here, it comes from the Worker for a valid code only and takes
    // the place of this page. That is why scripts inside of the page are allowed.
    const player = `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="referrer" content="no-referrer">
<meta name="robots" content="noindex,nofollow">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'unsafe-inline'; img-src 'self' data:; connect-src 'self' ${api} blob:; base-uri 'none'; form-action 'none'">
<meta name="theme-color" content="#170a21">
<title>Vibe Legends · ${w.beta}</title>
<link rel="icon" href="${up}../assets/hat.svg">
<style>html,body{margin:0;height:100%;background:#170a21;color:#fff3dc;font:600 18px/1.5 system-ui,sans-serif}body{display:grid;place-content:center;justify-items:center;gap:20px;text-align:center}p{margin:0;padding:0 24px;max-width:30em}a{color:#170a21;background:#ffd22e;border-radius:12px;padding:12px 22px;text-decoration:none}[hidden]{display:none}</style>
<script src="${up}../assets/${fingerprint('play.js')}" data-api="${api}"></script>
</head>
<body>
<p id="status" role="status">${w.playLoading}</p>
<a id="back" href="../" hidden>${w.beta}</a>
<noscript>${w.js}</noscript>
<script type="application/json" id="messages">${JSON.stringify(w).replaceAll('<', '\\u003c')}</script>
</body></html>`
    mkdirSync(out + path + 'play', { recursive: true })
    writeFileSync(out + path + 'play/index.html', player)
  }
