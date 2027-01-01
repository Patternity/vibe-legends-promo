// Fetches the game with the code of the tester and lets it take the place of this page.
;(() => {
  const code = location.hash.slice(1)
  if (location.hash || location.search) history.replaceState(null, '', location.pathname)
  const api = document.currentScript.dataset.api
  window.addEventListener('DOMContentLoaded', async () => {
    const $ = (s) => document.querySelector(s)
    const w = JSON.parse($('#messages').textContent)
    const stop = (words) => {
      $('#status').textContent = words
      $('#back').hidden = false
    }
    if (!/^VL-[\w-]{32}$/.test(code)) return stop(w.playAgain)
    try {
      const res = await fetch(api + '/v1/play', {
        method: 'POST',
        credentials: 'omit',
        cache: 'no-store',
        redirect: 'error',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code }),
        signal: AbortSignal.timeout(180000),
      })
      if (!res.ok) {
        const { error } = await res.json()
        return stop(
          { denied: w.denied, no_release: w.no_release, slow_down: w.slow_down }[error] || w.offline,
        )
      }
      const unpacked = res.body.pipeThrough(new DecompressionStream('gzip'))
      const data = await new Response(unpacked).arrayBuffer()
      // The length of the page, the page, the game: see web/testers.py of the game.
      const length = new DataView(data).getUint32(0, true)
      const page = new TextDecoder().decode(new Uint8Array(data, 4, length))
      window.vibe_game = new Uint8Array(data, 4 + length)
      document.open()
      document.write(page)
      document.close()
    } catch {
      stop(w.offline)
    }
  })
})()
