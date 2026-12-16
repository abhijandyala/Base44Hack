// Creatory answer widget (Phase 7 card 2). Built into public/widget.js by
// `npm run build:widget` (kept under 15 KB). One tag on a product page:
//   <script src="https://<app>/widget.js" data-creatory-key="KEY" async></script>
// Optional: data-product-url, data-shopify-product-id, data-sku, data-variant-id,
// data-target (a CSS selector to render into; default: right after the tag).
// It asks get_widget_answers when it scrolls near the viewport, renders in a
// shadow root, and loads each video only when its poster is tapped.
(function () {
  var script = document.currentScript || document.querySelector('script[data-creatory-key]:not([data-creatory-done])')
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
    '.f{font-size:15px;color:#404040;margin:0}'

  var playing = null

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
      video.addEventListener('play', function () {
        if (playing && playing !== video) playing.pause()
        playing = video
      })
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

  function render(data) {
    var answers = (data && data.answers) || []
    if (!answers.length) return
    var color = (data.brand && /^#[0-9a-f]{6}$/i.test(data.brand.color) && data.brand.color) || '#1269C1'
    var style = el('style', null, CSS)
    var w = el('section', 'w')
    w.style.setProperty('--a', color)
    w.setAttribute('aria-label', 'Answers from owners')
    w.appendChild(el('h2', 'h', 'Answers from owners'))
    var row = el('div', 'row')
    for (var i = 0; i < answers.length; i++) row.appendChild(card(answers[i], color))
    w.appendChild(row)
    root.replaceChildren(style, w)
  }

  function load() {
    var body = { widget_key: key, product: product() }
    if (d.variantId) body.variant_id = d.variantId
    fetch(origin + '/functions/get_widget_answers', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      credentials: 'omit',
    })
      .then(function (r) { return r.ok ? r.json() : null })
      .then(function (j) { if (j) render(j.data || j) })
      .catch(function () {})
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
})()
