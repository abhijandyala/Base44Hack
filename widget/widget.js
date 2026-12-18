// Creatory answer widget (Phase 7 card 2). Built into public/widget.js by
// `npm run build:widget` (kept under 15 KB). One tag on a product page:
//   <script src="https://<app>/widget.js" data-creatory-key="KEY" async></script>
// Optional: data-product-url, data-shopify-product-id, data-sku, data-variant-id,
// data-target (a CSS selector to render into; default: right after the tag).
// It asks get_widget_answers when it scrolls near the viewport, renders in a
// shadow root, and loads each video only when its poster is tapped. When the page
// is a known product it also shows an Ask owners box (ask_owners). Plays, watch
// time and add-to-cart clicks after a play go to Railway's /public/events.
(function () {
  // Every tag on the page gets its own widget. Tags put in later (Shopify's theme
  // editor re-renders a section without running its scripts) are picked up on
  // shopify:section:load.
  var PENDING = 'script[data-creatory-key]:not([data-creatory-done])'
  function boot(scope) {
    var list = scope && scope.querySelectorAll ? scope.querySelectorAll(PENDING) : []
    for (var i = 0; i < list.length; i++) mount(list[i])
  }
  if (document.currentScript) mount(document.currentScript)
  boot(document)
  if (!window.__creatoryWidget) {
    window.__creatoryWidget = 1
    document.addEventListener('shopify:section:load', function (e) { boot(e.target) })
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { boot(document) })
  }

  function mount(script) {
    if (!script || script.getAttribute('data-creatory-done')) return
    script.setAttribute('data-creatory-done', '1')
    var d = script.dataset
    var key = d.creatoryKey
    if (!key) return
    var origin = new URL(script.src, location.href).origin

    var host = document.createElement('div')
    host.setAttribute('data-creatory-answers', '')
    var target = d.target && document.querySelector(d.target)
    if (target) target.appendChild(host)
    else script.parentNode.insertBefore(host, script.nextSibling)
    var root = host.attachShadow ? host.attachShadow({ mode: 'open' }) : host

    function product() {
      var p = {}
      if (d.shopifyProductId) p.shopify_product_id = d.shopifyProductId
      if (d.sku) p.sku = d.sku
      p.url = d.productUrl || location.origin + location.pathname
      return p
    }

    function el(tag, cls, text) {
      var n = document.createElement(tag)
      if (cls) n.className = cls
      if (text != null) n.textContent = text
      return n
    }
    var safe = function (u) { return typeof u === 'string' && /^https:\/\//.test(u) ? u : null }

    var CSS =
      ':host{all:initial;display:block}' +
      '.w{font:16px/1.4 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;color:#0a0a0a;margin:24px 0}' +
      '.h{font-size:22px;font-weight:600;letter-spacing:-.01em;margin:0 0 16px}' +
      '.row{display:flex;gap:16px;overflow-x:auto;scroll-snap-type:x mandatory;padding-bottom:8px}' +
      '.c{flex:0 0 240px;scroll-snap-align:start;display:flex;flex-direction:column;gap:12px}' +
      '.q{font-size:17px;font-weight:600;margin:0}' +
      '.v{position:relative;aspect-ratio:9/16;border-radius:12px;overflow:hidden;background:linear-gradient(160deg,var(--a),#0a0a0a)}' +
      '.v img,.v video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;border:0}' +
      '.p{position:absolute;inset:0;display:grid;place-items:center;background:none;border:0;cursor:pointer;padding:0}' +
      '.p span{width:64px;height:64px;border-radius:999px;background:rgba(255,255,255,.94);display:grid;place-items:center;box-shadow:0 8px 24px rgba(0,0,0,.25)}' +
      '.p svg{width:24px;height:24px;margin-left:4px;fill:var(--a)}' +
      '.p:focus-visible{outline:3px solid var(--a);outline-offset:-3px}' +
      '.l{position:absolute;left:10px;bottom:10px;right:10px;font-size:14px;font-weight:600;color:#fff;background:rgba(10,10,10,.62);border-radius:8px;padding:6px 10px;pointer-events:none}' +
      '.o{display:flex;align-items:center;gap:10px}' +
      '.o img,.o i{width:36px;height:36px;border-radius:999px;object-fit:cover;flex:none;background:#e5e5e5}' +
      '.n{font-size:16px;font-weight:600;margin:0}' +
      '.f{font-size:15px;color:#404040;margin:0}' +
      '.a{margin-top:16px;display:flex;flex-direction:column;gap:12px;max-width:520px}' +
      '.b{font:inherit;font-size:16px;font-weight:600;border-radius:999px;padding:12px 20px;cursor:pointer;border:1px solid var(--a);background:#fff;color:var(--a);align-self:flex-start}' +
      '.b.s{background:var(--a);color:#fff}' +
      '.b:disabled{opacity:.6;cursor:default}' +
      '.a textarea,.a input[type=email]{font:inherit;font-size:16px;border:1px solid #d4d4d4;border-radius:8px;padding:12px;color:#0a0a0a;background:#fff}' +
      '.a textarea{min-height:88px;resize:vertical}' +
      '.k{display:flex;gap:8px;align-items:flex-start;font-size:15px;color:#262626}' +
      '.m{font-size:16px;margin:0}.e{color:#b91c1c}'

    var playing = null

    // Play counting (card 5): impressions, one play per answer per page view, watch
    // time, and an add-to-cart click after an answer was played. Sent in batches of up
    // to 50 to Railway's /public/events, each with the answer's stats token.
    var stats = { url: null, q: [], t: 0, open: [] }
    function track(a, type, ms) {
      if (!stats.url || !a.stats_token) return
      var e = { answer_id: a.id, token: a.stats_token, type: type }
      if (ms) e.ms = ms
      stats.q.push(e)
      if (stats.q.length >= 50) flush()
      else if (!stats.t) stats.t = setTimeout(flush, 3000)
    }
    function flush(beacon) {
      clearTimeout(stats.t)
      stats.t = 0
      while (stats.q.length) {
        var body = JSON.stringify({ widget_key: key, events: stats.q.splice(0, 50) })
        if (beacon && navigator.sendBeacon) navigator.sendBeacon(stats.url, new Blob([body], { type: 'text/plain' }))
        else fetch(stats.url, { method: 'POST', body: body, headers: { 'content-type': 'text/plain' }, keepalive: true, credentials: 'omit' }).catch(function () {})
      }
    }
    function leaving() {
      for (var i = 0; i < stats.open.length; i++) stats.open[i]()
      flush(true)
    }
    addEventListener('pagehide', leaving)
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') leaving() })
    if (!window.__creatoryCart) {
      window.__creatoryCart = 1
      var onCart = function () {
        var l = window.__creatoryLast
        if (l && !l.sent) {
          l.sent = 1
          l.track(l.a, 'add_to_cart')
          l.flush()
        }
      }
      document.addEventListener('submit', function (e) { if (/\/cart\/add/.test((e.target && e.target.getAttribute && e.target.getAttribute('action')) || '')) onCart() }, true)
      document.addEventListener('click', function (e) {
        var t = e.target
        if (t && t.closest && t.closest('[name="add"],[data-add-to-cart],.add-to-cart,.product-form__submit,.add_to_cart')) onCart()
      }, true)
    }

    function card(a, brandColor) {
      var c = el('article', 'c')
      if (a.question_text) c.appendChild(el('p', 'q', a.question_text))
      var v = el('div', 'v')
      var poster = safe(a.poster_url)
      if (poster) {
        var img = el('img')
        img.src = poster
        img.alt = ''
        img.loading = 'lazy'
        v.appendChild(img)
      }
      var btn = el('button', 'p')
      btn.type = 'button'
      btn.setAttribute('aria-label', 'Play answer' + (a.question_text ? ': ' + a.question_text : ''))
      btn.innerHTML = '<span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4l14 8-14 8z"/></svg></span>'
      v.appendChild(btn)
      var label = el('div', 'l', a.label)
      v.appendChild(label)
      btn.addEventListener('click', function () {
        var src = safe(a.video_url)
        if (!src) return
        var video = el('video')
        video.src = src
        video.controls = true
        video.playsInline = true
        video.setAttribute('playsinline', '')
        video.preload = 'auto'
        if (poster) video.poster = poster
        var cap = safe(a.captions_url)
        if (cap) {
          video.crossOrigin = 'anonymous'
          var t = el('track')
          t.kind = 'captions'
          t.srclang = 'en'
          t.label = 'English'
          t.src = cap
          video.appendChild(t)
        }
        var played = false
        var last = 0
        var acc = 0
        function watched() {
          var ms = Math.round(acc)
          acc = 0
          if (ms >= 1) track(a, 'watch', Math.min(ms, 600000))
        }
        stats.open.push(watched)
        video.addEventListener('play', function () {
          if (playing && playing !== video) playing.pause()
          playing = video
          if (!played) {
            played = true
            track(a, 'play')
          }
          window.__creatoryLast = { a: a, track: track, flush: flush }
        })
        video.addEventListener('timeupdate', function () {
          var d = video.currentTime - last
          last = video.currentTime
          if (d > 0 && d < 2) acc += d * 1000
          if (acc >= 30000) watched()
        })
        video.addEventListener('seeking', function () { last = video.currentTime })
        video.addEventListener('pause', watched)
        video.addEventListener('ended', watched)
        v.replaceChildren(video, label)
        label.style.bottom = '56px'
        var p = video.play()
        if (p && p.catch) p.catch(function () {})
        video.focus()
      })
      c.appendChild(v)
      var cc = a.creator_card || {}
      var o = el('div', 'o')
      var photo = safe(cc.photo_url)
      if (photo) {
        var pi = el('img')
        pi.src = photo
        pi.alt = ''
        pi.loading = 'lazy'
        o.appendChild(pi)
      } else o.appendChild(el('i'))
      var who = el('div')
      who.appendChild(el('p', 'n', cc.first_name || 'An owner'))
      if (cc.fit_line) who.appendChild(el('p', 'f', cc.fit_line))
      o.appendChild(who)
      c.appendChild(o)
      return c
    }

    function call(name, body) {
      return fetch(origin + '/functions/' + name, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
        credentials: 'omit',
      }).then(function (r) {
        return r.json().catch(function () { return {} }).then(function (j) {
          if (!r.ok) throw j
          return j.data || j
        })
      })
    }

    // Ask owners: a question (and, with consent, an email for one note when it's answered).
    function askBox() {
      var a = el('div', 'a')
      var open = el('button', 'b', 'Ask owners a question')
      open.type = 'button'
      a.appendChild(open)
      open.addEventListener('click', function () {
        var form = el('form', 'a')
        var q = el('textarea')
        q.maxLength = 200
        q.required = true
        q.placeholder = 'What do you want to know?'
        q.setAttribute('aria-label', 'Your question')
        var em = el('input')
        em.type = 'email'
        em.placeholder = 'Email (optional)'
        em.setAttribute('aria-label', 'Email (optional)')
        var k = el('label', 'k')
        var cb = el('input')
        cb.type = 'checkbox'
        k.appendChild(cb)
        k.appendChild(el('span', null, 'Email me once when an owner answers'))
        var msg = el('p', 'm')
        msg.setAttribute('role', 'status')
        var send = el('button', 'b s', 'Ask')
        send.type = 'submit'
        form.append(q, em, k, send, msg)
        form.addEventListener('submit', function (ev) {
          ev.preventDefault()
          send.disabled = true
          msg.className = 'm'
          msg.textContent = ''
          var body = { widget_key: key, product: product(), question_text: q.value }
          if (em.value.trim()) { body.email = em.value.trim(); body.consent = cb.checked }
          call('ask_owners', body)
            .then(function (r) {
              form.replaceChildren(el('p', 'm', 'Thanks. Owners will see your question.' + (r.will_email ? " We'll email you once when it's answered." : '')))
            })
            .catch(function (e) {
              send.disabled = false
              msg.className = 'm e'
              msg.textContent = (e && e.field_errors && e.field_errors[0] && e.field_errors[0].message) || (e && e.message) || 'Something went wrong. Try again.'
            })
        })
        a.replaceChildren(form)
        q.focus()
      })
      return a
    }

    function render(data) {
      var answers = (data && data.answers) || []
      if (!answers.length && !data.ask_enabled) return
      var color = (data.brand && /^#[0-9a-f]{6}$/i.test(data.brand.color) && data.brand.color) || '#1269C1'
      var style = el('style', null, CSS)
      var w = el('section', 'w')
      w.style.setProperty('--a', color)
      var title = answers.length ? 'Answers from owners' : 'Ask people who own it'
      w.setAttribute('aria-label', title)
      w.appendChild(el('h2', 'h', title))
      if (answers.length) {
        var row = el('div', 'row')
        for (var i = 0; i < answers.length; i++) row.appendChild(card(answers[i], color))
        w.appendChild(row)
        stats.url = safe(data.events_url)
        for (var j = 0; j < answers.length; j++) track(answers[j], 'impression')
      }
      if (data.ask_enabled) w.appendChild(askBox())
      root.replaceChildren(style, w)
    }

    function load() {
      var body = { widget_key: key, product: product() }
      if (d.variantId) body.variant_id = d.variantId
      call('get_widget_answers', body).then(render).catch(function () {})
    }

    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (entries) {
        if (entries.some(function (e) { return e.isIntersecting })) {
          io.disconnect()
          load()
        }
      }, { rootMargin: '600px 0px' })
      io.observe(host)
    } else load()
  }
})()
