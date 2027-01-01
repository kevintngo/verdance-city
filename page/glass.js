'use strict'

const glass = (() => {
  const { rooms, plain, fetchScript, redraw } = town
  const sheet = document.getElementById('sheet'), pane = document.getElementById('glass')
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
  const SEEN = ['sheet', 'folk', 'fair', 'calm', 'tooth', 'fill', 'dusk', 'air', 'ridge', 'chart', 'was']
  const COMING = 2300
  const FAR = 1.3
  const SHARE = { fill: .25, dusk: .5, air: .5 }
  const charted = r => !r.bare || r.name === 'west1' || r.name === 'east1'
  const people = document.createElement('canvas').getContext('2d')
  let gl = null, dead = false, soon = null, book = null
  let bags = {}, tools = new Map(), broken = new Set()
  let W = 0, H = 0, fine = 1
  let choice = null, laid = null, last = null, since = 0
  let was = null

  function able() {
    if (!gl && !dead) {
      gl = pane.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false })
      if (gl) dress(); else dead = true
    }
    return !dead
  }
  function dress() {
    soon = gl.getExtension('KHR_parallel_shader_compile')
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE)
    gl.bindVertexArray(gl.createVertexArray())
    gl.blendEquation(gl.MAX)
  }

  function skin(w, h, small, wrap = gl.CLAMP_TO_EDGE) {
    const t = gl.createTexture()
    gl.activeTexture(gl.TEXTURE15)
    gl.bindTexture(gl.TEXTURE_2D, t)
    if (w) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, small ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap)
    return t
  }
  function bag(w, h, small, wrap) {
    const b = { skin: skin(w, h, small, wrap), frame: gl.createFramebuffer(), w, h }
    gl.bindFramebuffer(gl.FRAMEBUFFER, b.frame)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, b.skin, 0)
    return b
  }
  function drop(k) {
    if (!bags[k]) return
    gl.deleteTexture(bags[k].skin)
    gl.deleteFramebuffer(bags[k].frame)
    delete bags[k]
  }
  function shrink(b) {
    gl.activeTexture(gl.TEXTURE15)
    gl.bindTexture(gl.TEXTURE_2D, b.skin)
    gl.generateMipmap(gl.TEXTURE_2D)
  }
  function ridges() {
    const from = plain(book.ridge), v = new DataView(from.buffer, from.byteOffset, from.byteLength), all = new Float32Array(from.length / 2)
    for (let i = 0; i < all.length; i++) all[i] = v.getUint16(i * 2, true) / 1000 - 10
    bags.ridge = { skin: skin(0, 0) }
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, all.length / 8, 2, 0, gl.RGBA, gl.FLOAT, all)
  }
  function cut() {
    const w = Math.round(sheet.width * fine), h = Math.round(sheet.height * fine)
    if (bags.sheet && w === W && h === H && bags.sheet.w === sheet.width && bags.sheet.h === sheet.height) return
    W = pane.width = w; H = pane.height = h
    for (const k of ['sheet', 'folk', 'fair', 'calm', 'was', ...Object.keys(SHARE)]) drop(k)
    was = null
    const hw = W + 1 >> 1, hh = H + 1 >> 1
    bags.sheet = bag(sheet.width, sheet.height)
    bags.folk = bag(sheet.width, sheet.height)
    bags.fair = bag(hw, hh)
    bags.calm = bag(hw, hh, true)
    if (!bags.ridge) ridges()
    if (!bags.tooth) { bags.tooth = bag(512, 512, true, gl.REPEAT); pass('tooth', bags.tooth); shrink(bags.tooth) }
  }

  function tool(name) {
    let t = tools.get(name)
    if (!t) {
      t = { made: gl.createProgram() }
      for (const [kind, text] of [[gl.VERTEX_SHADER, name === 'hang' ? book.part : book.whole], [gl.FRAGMENT_SHADER, book.styles[name]?.glsl ?? book[name]]]) {
        const s = gl.createShader(kind)
        gl.shaderSource(s, text)
        gl.compileShader(s)
        gl.attachShader(t.made, s)
        t.why = (t.why ?? '') + (gl.getShaderInfoLog(s) ?? '')
        gl.deleteShader(s)
      }
      gl.linkProgram(t.made)
      tools.set(name, t)
    }
    if (t.at) return t
    if (soon && !gl.getProgramParameter(t.made, soon.COMPLETION_STATUS_KHR)) return
    if (!gl.getProgramParameter(t.made, gl.LINK_STATUS)) { if (!gl.isContextLost()) { console.warn(`${name} does not work here`, t.why); broken.add(name) } return }
    t.at = new Map()
    for (let i = 0; i < gl.getProgramParameter(t.made, gl.ACTIVE_UNIFORMS); i++) { const { name, type } = gl.getActiveUniform(t.made, i); t.at.set(name, [gl.getUniformLocation(t.made, name), type]) }
    return t
  }
  function pass(name, to, values = {}) {
    const { made, at } = tool(name)
    gl.useProgram(made)
    gl.bindFramebuffer(gl.FRAMEBUFFER, to?.frame ?? null)
    gl.viewport(0, 0, to?.w ?? W, to?.h ?? H)
    for (const [key, [where, type]] of at) {
      const unit = SEEN.indexOf(key), v = key === 'hung' ? +!to : values[key]
      if (unit >= 0) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, v ?? bags[key].skin); gl.uniform1i(where, unit) }
      else if (type === gl.FLOAT) gl.uniform1f(where, v)
      else if (type === gl.FLOAT_VEC2) gl.uniform2fv(where, v)
      else if (type === gl.FLOAT_VEC3) gl.uniform3fv(where, v)
      else gl.uniform4fv(where, v)
    }
    gl.drawArrays(name === 'hang' ? gl.TRIANGLE_STRIP : gl.TRIANGLES, 0, name === 'hang' ? 4 : 3)
  }

  const needs = (name, c) => [...(c.pens !== 1 ? ['fair', 'calm'] : []), ...(book.styles[name].charts.length ? ['hang'] : []), name]

  function ask(name) {
    let all = true
    for (const kind of book.styles[name].charts) for (const r of rooms) {
      if (!charted(r) || r.far >= 0.4) continue
      const c = (r.charts ??= {})[kind] ??= {}
      if (!c.state) { c.state = 'coming'; fetchScript({ src: `page/${r.name}-${kind}.js`, size: 1e5, came: () => c.state !== 'coming', lost: () => { c.state = 'lost' } }) }
      if (!r.far && !c.skin && c.state !== 'lost') all = false
    }
    return all
  }
  function leave(kinds) {
    for (const r of rooms) for (const k in r.charts) if (r.charts[k]?.skin && !kinds.includes(k)) { gl.deleteTexture(r.charts[k].skin); delete r.charts[k] }
  }
  function spread(kind, shot, now) {
    const to = bags[kind] ??= bag(Math.ceil(W * SHARE[kind]), Math.ceil(H * SHARE[kind]), SHARE[kind] < 1)
    gl.bindFramebuffer(gl.FRAMEBUFFER, to.frame)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.enable(gl.BLEND)
    for (const r of rooms) {
      if (!charted(r)) continue
      const c = r.charts?.[kind]
      if (!c?.skin) continue
      if (r.far > FAR) { gl.deleteTexture(c.skin); delete r.charts[kind]; continue }
      if (r.far > 0) continue
      const lit = calm ? 1 : Math.min(1, (now - (c.lit ??= now)) / 1100), k = shot.zoom / sheet.width, l = shot.zoom / sheet.height
      const x = shot.x / sheet.width + r.x * k, up = r.foot, y = shot.y / sheet.height + up * l
      pass('hang', to, { chart: c.skin, lit: lit * lit * (3 - 2 * lit), place: [x, y, x + r.w * k, y + (r.y + r.h - up) * l] })
      if (lit < 1) requestAnimationFrame(redraw)
    }
    gl.disable(gl.BLEND)
    if (SHARE[kind] < 1) shrink(to)
  }
  function chart(name, kind, text) {
    const r = rooms.find(q => q.name === name), c = r.charts[kind]
    c.state = 'here'
    createImageBitmap(new Blob([plain(text)], { type: 'image/jpeg' }), { colorSpaceConversion: 'none' }).then(pic => {
      if (![choice.style, laid].some(s => s && book.styles[s].charts.includes(kind))) { delete r.charts[kind]; pic.close(); return }
      c.skin = skin(0, 0, true)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB8, gl.RGB, gl.UNSIGNED_BYTE, pic)
      gl.generateMipmap(gl.TEXTURE_2D)
      pic.close()
      loaded = performance.now()
      redraw()
    }).catch(e => console.warn(`${name} ${kind}: ${e.message}`))
  }

  let fence = null, began = 0, asked = 0, slow = 0, loaded = -1e9, waiting = false
  function watch() {
    if (!fence || gl.isContextLost()) return
    const took = performance.now() - began
    if (gl.getSyncParameter(fence, gl.SYNC_STATUS) !== gl.SIGNALED && took < 400) { asked++; requestAnimationFrame(watch); return }
    gl.deleteSync(fence)
    fence = null
    if (performance.now() - loaded > 400) slow = took > 42 && asked ? slow + 1 : Math.max(0, slow - 0.25)
    if (slow > 6 && fine > 0.5 && !was) { fine -= 0.25; slow = 0; waiting = true }
    if (waiting) { waiting = false; redraw() }
  }

  const untouched = c => c.style === 'drawn' && c.mood === 'drawn' && c.pens === 1 && !c.turn[0] && !c.turn[1] && c.turn[2] === 1 && c.turn[3] === 1
  function hang(on) {
    pane.hidden = !on
    sheet.style.opacity = on ? 0 : ''
    if (!on && town.apart) sheet.getContext('2d').drawImage(people.canvas, 0, 0)
  }
  function put(b, from) {
    gl.activeTexture(gl.TEXTURE15)
    gl.bindTexture(gl.TEXTURE_2D, b.skin)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, from)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
  }
  function after(shot, now) {
    const bare = !choice || untouched(choice) || broken.has(choice.style)
    if (bare && (!laid || laid === 'drawn' && !was || !last?.moving)) { hang(false); town.apart = laid = last = was = null; return }
    if (!able() || gl.isContextLost()) { hang(false); return }
    if (!town.apart) { town.apart = people; redraw(); return }
    if (fence) { waiting = true; return }
    const next = broken.has(choice.style) ? 'drawn' : choice.style, turn = laid !== next && choice.moving && !choice.first
    const ready = (name, c) => [...needs(name, c), ...(bags.tooth ? [] : ['tooth'])].map(tool).every(Boolean)
    const here = ask(next) || now - since > 4000
    if (laid !== next) {
      requestAnimationFrame(redraw)
      if (!ready(next, choice) || turn && !(here && ready(laid ?? 'drawn', last ?? { pens: 1 }))) { if (laid && ready(laid, last)) return show(laid, last, shot, now, null); hang(false); return }
    }
    cut()
    if (turn) {
      was = { at: now, here: spot(shot) }
      drop('was')
      show(laid ?? 'drawn', last ?? { ...choice, style: 'drawn', mood: 'drawn', pens: 1, turn: [0, 0, 1, 1] }, shot, now, bags.was = bag(W, H))
      for (const r of rooms) for (const kind of book.styles[next].charts) if (r.charts?.[kind]?.skin) r.charts[kind].lit ??= 0
    }
    laid = next
    last = choice
    show(laid, choice, shot, now, null)
  }
  const spot = shot => [(sheet.width / 2 - shot.x) / shot.zoom, (sheet.height / 2 - shot.y) / shot.zoom, shot.zoom * fine]
  function show(style, c, shot, now, to) {
    cut()
    put(bags.sheet, sheet)
    put(bags.folk, people.canvas)
    const { charts } = book.styles[style]
    if (!to) for (const kind in SHARE) if (!charts.includes(kind)) drop(kind)
    const come = to || !was ? 1 : Math.min(1, (now - was.at) / COMING)
    if (!to && come >= 1) { was = null; drop('was'); if (style === choice.style) leave(charts) }
    else if (!to) requestAnimationFrame(redraw)
    const values = {
      size: [W, H], reach: Math.min(7, Math.max(2.2, 1 + 1.35 * shot.zoom)) * fine,
      here: spot(shot), dots: shot.dpr * fine, now: troupe.tick(now) / 12, come, whence: was?.here ?? [0, 0, 1], was: bags.was && !to ? bags.was.skin : bags.sheet.skin,
      strength: style === 'drawn' ? 0 : c.strength, weather: c.weather, pens: c.pens, turn: c.turn, ...book.moods[c.mood]
    }
    for (const name of needs(style, c)) {
      if (name === 'hang') for (const kind of charts) spread(kind, shot, now)
      else pass(name, name === style ? to : bags[name], values)
      if (name === 'calm') shrink(bags.calm)
    }
    if (to) return
    hang(true)
    began = performance.now()
    asked = 0
    fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
    gl.flush()
    requestAnimationFrame(watch)
  }

  pane.addEventListener('webglcontextlost', e => {
    e.preventDefault()
    bags = {}; tools = new Map(); fence = laid = last = was = null
    for (const r of rooms) r.charts = undefined
    hang(false)
  })
  pane.addEventListener('webglcontextrestored', () => { dress(); redraw() })
  town.after = after

  return {
    chart,
    styles(b) { book = b; panel(b) },
    able,
    lay(c) {
      if (c.style !== choice?.style) since = performance.now()
      choice = { ...c, first: !choice || choice.first && choice.style === c.style }
      redraw()
    },
    get broken() { return !!choice && !untouched(choice) && (dead || broken.has(choice.style)) },
    get busy() { return !!choice && !untouched(choice) && laid !== choice.style && !this.broken },
    get lit() { const kinds = book.styles[choice.style].charts, now = performance.now(); return rooms.every(r => r.far > .01 || kinds.every(k => { if (!charted(r)) return true; const c = r.charts?.[k]; return c?.state === 'lost' || c?.skin && now - c.lit > 1200 })) }
  }
})()
