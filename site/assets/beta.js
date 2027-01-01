;(() => {
  let invitation = location.hash.slice(1)
  if (location.hash || location.search) history.replaceState(null, '', location.pathname)
  const api = document.currentScript.dataset.api
  window.addEventListener('DOMContentLoaded', () => {
    const $ = (s) => document.querySelector(s)
    const w = JSON.parse($('#messages').textContent)
    const lang = document.documentElement.lang
    const code = $('#code'),
      form = $('#unlock'),
      build = $('#build'),
      platform = $('#platform')
    let secret = '',
      release,
      busy = false
    const status = (msg) => {
      $('#status').textContent = msg
    }
    function loading(value) {
      busy = value
      for (const field of document.querySelectorAll('.ticket button,input,select'))
        field.disabled = value
      $('.ticket').setAttribute('aria-busy', String(value))
    }
    function reset() {
      secret = ''
      code.value = ''
      release = null
      form.hidden = false
      build.hidden = true
      status('')
      code.focus()
    }
    $('#reset').onclick = reset
    async function request(route, data, success) {
      if (busy) return
      loading(true)
      status(route === 'unlock' ? w.checking : w.preparing)
      try {
        const res = await fetch(api + '/v1/' + route, {
          method: 'POST',
          credentials: 'omit',
          cache: 'no-store',
          redirect: 'error',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data),
          signal: AbortSignal.timeout(15000),
        })
        const json = await res.json()
        if (!res.ok) {
          if (['denied', 'changed', 'invalid'].includes(json.error)) reset()
          status(
            {
              denied: w.denied,
              invalid: w.denied,
              no_release: w.no_release,
              slow_down: w.slow_down,
              changed: w.changed,
            }[json.error] || w.offline,
          )
          return
        }
        success(json)
      } catch {
        status(w.offline)
      } finally {
        loading(false)
      }
    }
    function showFile() {
      const file = release.builds.find((x) => x.platform === platform.value)
      $('#digest').textContent = file.sha256
      const mb = file.bytes / 1048576
      $('#download span').textContent =
        '· ' +
        (mb >= 1 ? mb : file.bytes / 1024).toLocaleString(lang, { maximumFractionDigits: 2 }) +
        ' ' +
        (mb >= 1 ? 'MiB' : 'KiB')
    }
    platform.onchange = showFile
    function unlock() {
      const input = code.value.trim()
      if (!/^VL-[\w-]{32}$/.test(input)) return status(w.denied)
      request('unlock', { code: input }, (data) => {
        secret = input
        code.value = ''
        release = data
        $('#version').textContent = 'Vibe Legends ' + data.version
        $('#published').textContent = new Date(data.published_at * 1000).toLocaleDateString(lang, {
          dateStyle: 'long',
        })
        $('#notes').textContent =
          (lang === 'ru' ? data.notes_ru : data.notes) || data.notes || data.notes_ru || w.empty
        const preferred = /Win/.test(navigator.platform)
          ? 'windows'
          : /Mac/.test(navigator.platform)
            ? 'macos'
            : 'linux'
        const names = { linux: 'Linux x64', windows: 'Windows x64', macos: 'macOS' }
        platform.replaceChildren(
          ...data.builds.map(({ platform: k }) => new Option(names[k], k, false, k === preferred)),
        )
        showFile()
        $('#web').hidden = !data.web
        if (data.web) $('#play span').textContent = '· ' + data.web.version
        form.hidden = true
        build.hidden = false
        status(w.ready)
      })
    }
    form.onsubmit = (e) => {
      e.preventDefault()
      unlock()
    }
    $('#download').onclick = () =>
      request('link', { code: secret, platform: platform.value, version: release.version }, (data) => {
        if (!data.url.startsWith(api + '/v1/file/')) throw Error()
        status(w.tryAgain)
        location.assign(data.url)
      })
    // Nobody downloads a build for computers to a phone.
    if (matchMedia('(pointer: coarse)').matches) $('#published').after($('#web'))
    // After a # the code never leaves the browser, like in an invitation.
    $('#play').onclick = () => location.assign('play/#' + secret)
    if (invitation) {
      if (invitation.length <= 64) code.value = invitation
      invitation = ''
      unlock()
    }
    window.addEventListener('pagehide', () => {
      secret = ''
      code.value = ''
    })
    window.addEventListener('pageshow', (e) => {
      if (e.persisted) reset()
    })
  })
})()
