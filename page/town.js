'use strict'

function pen() {
  const T = 512, all = T * T
  const kept = new Map()
  let ink, px, ground, grain, wet, out
  const bytes = (at, n) => new Uint8Array(ink.memory.buffer, at, n)
  const space = n => ink.blood_alloc(n || 1, 16) >>> 0
  const put = data => { const at = space(data.length); bytes(at, data.length).set(data); return at }
  const drop = (at, n) => ink.blood_free(at, n || 1)

  const tasks = {
    start({ module }) {
      ink = new WebAssembly.Instance(module, {}).exports
      ink.__wasm_call_ctors?.()
      px = space(all * 12); ground = space(all * 12); grain = space(all * 4); wet = space(all * 4); out = space(all * 4)
      bytes(wet, all * 4).fill(0)
    },

    open({ n, small, size, jpeg, w, h }) {
      const a = put(small), b = space(size)
      const got = ink.ink_unfold(a, small.length, b, size, 0) >>> 0
      const lines = bytes(b, got).slice()
      drop(a, small.length); drop(b, size)
      if (!got) throw new Error('its lines are damaged')
      const washes = []
      const j = put(jpeg)
      let from = space(w * h * 3)
      const good = ink.ink_unwash(j, jpeg.length, from, w * h * 3)
      drop(j, jpeg.length)
      if (!good) { drop(from, w * h * 3); throw new Error('its washes are damaged') }
      for (let i = 0; i < 4; i++) {
        washes.push({ w, h, data: bytes(from, w * h * 3).slice() })
        const hw = w >> 1, hh = h >> 1
        if (i < 3) { const next = space(hw * hh * 3); ink.ink_halve(from, w * h * 3, w, h, next, hw * hh * 3); drop(from, w * h * 3); from = next }
        else drop(from, w * h * 3)
        w = hw; h = hh
      }
      postMessage({ opened: n, lines, washes }, [lines.buffer, ...washes.map(q => q.data.buffer)])
    },

    forget({ key }) {
      const had = kept.get(key)
      if (!had) return
      drop(had.shade, all * 2)
      for (const p of had.parts) { if (p.wash) drop(p.wash.at, p.wash.size); drop(p.lines, p.size) }
      kept.delete(key)
    },

    async tile({ key, x, y, zoom, w = T, h = T, parts, beats, keep }) {
      let had = kept.get(key)
      if (!had) {
        had = { shade: space(all * 2), parts: parts.map(p => ({ lines: put(p.lines), size: p.lines.length, wash: p.wash && { ...p.wash, at: put(p.wash.data), size: p.wash.data.length } })) }
        ink.ink_paper(had.shade, all * 2, T, x, y, zoom)
        kept.set(key, had)
      }
      ink.ink_ground(ground, all, grain, all, had.shade, all * 2)
      parts.forEach((p, i) => {
        const q = had.parts[i].wash
        if (q && p.time > 0) ink.ink_wash(ground, all, grain, all, T, q.at, q.size, q.w, q.h, q.x, q.y, q.each, q.right, p.x, p.y, 0, p.time, zoom)
      })
      const made = []
      for (const beat of beats) {
        ink.ink_copy(ground, all, px, all)
        parts.forEach((p, i) => ink.ink_lines(px, all, wet, all, T, had.parts[i].lines, had.parts[i].size, p.x, p.y, zoom, 0, Math.round(p.time * 256), beat))
        ink.ink_show(px, all, out, all * 4)
        made.push(await createImageBitmap(new ImageData(new Uint8ClampedArray(bytes(out, all * 4)), T, T), 0, 0, w, h))
      }
      if (!keep) tasks.forget({ key })
      postMessage({ key, made, room: ink.memory.buffer.byteLength }, made)
    },

    cast({ n, small, size }) {
      const a = put(small), b = space(size)
      const got = ink.ink_unfold(a, small.length, b, size, 1) >>> 0
      const data = bytes(b, got).slice()
      drop(a, small.length); drop(b, size)
      if (!got) throw new Error('its people are damaged')
      postMessage({ cast: n, data }, [data.buffer])
    },

    async cels({ job, w, h, data, list }) {
      const n = w * h * 4, at = space(n), d = put(data)
      bytes(at, n).fill(0)
      let q = d
      for (const c of list) {
        ink.ink_cel(at, n, w, c.x, c.y, c.w, c.h, c.fx, c.fy, c.zoom, q, c.paints, q + c.paints, c.cover, c.cw, c.ch, c.cell, c.kind, q + c.paints + c.cover, c.lines)
        q += c.paints + c.cover + c.lines
      }
      const pic = await createImageBitmap(new ImageData(new Uint8ClampedArray(bytes(at, n)), w, h))
      drop(at, n); drop(d, data.length)
      postMessage({ job, pic, room: ink.memory.buffer.byteLength }, [pic])
    }
  }
  let line = Promise.resolve()
  onmessage = ({ data }) => { line = line.then(() => tasks[data.do](data)).catch(e => postMessage({ failed: data.do, n: data.n, key: data.key, job: data.job, why: String(e?.message ?? e) })) }
}

const town = (() => {
  const T = 512
  const EDGE = 64
  const FAR = 0.16
  const canvas = document.getElementById('sheet')
  const screen = canvas.getContext('2d', { alpha: false })
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
  let resting = calm
  troupe.rest(calm)
  const phone = matchMedia('(pointer: coarse)').matches
  const thrifty = phone || navigator.connection?.saveData === true
  const REACH = thrifty ? 0.35 : 0.5
  const ALONG = 8000
  const PLACES = phone ? 5 : 9
  const TILES = phone ? 34 : 120
  const pens = [], rooms = []
  const strips = []
  const levels = []
  let W = 0, H = 0, dpr = 1
  let edge = { left: 0, top: 0, right: 1, bottom: 1 }
  const view = { x: 0, y: 0, zoom: 1 }
  let least = 0.05, most = 4
  let speed = null, goal = null, touched = false
  let dirty = true, beat = 0, lastBeat = 0, lastTick = 0, moved = 0, planned = 0, handed = 0
  const PAPER = '#efe6d3'

  const plain = text => {
    if (Uint8Array.fromBase64) return Uint8Array.fromBase64(text)
    const s = atob(text), b = new Uint8Array(s.length)
    for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i)
    return b
  }
  const come = {}
  const SHEET = 8e5, FOLK = 1.8e6, INK = 4.3e5
  async function bring(src, size) {
    if (!location.protocol.startsWith('http')) return src
    try {
      const answer = await fetch(src)
      if (!answer.ok) return src
      const reader = answer.body.getReader(), parts = []
      for (let got = 0; ;) {
        const { done, value } = await reader.read()
        if (done) break
        parts.push(value)
        got += value.length
        come[src] = Math.min(0.97, got / size)
      }
      return URL.createObjectURL(new Blob(parts, { type: 'text/javascript' }))
    } catch { return src }
  }
  async function fetchScript({ src, size, came, lost = () => {}, over = () => {} }, again = 2) {
    const s = document.createElement('script'), from = await bring(src, size)
    s.src = from
    s.onload = s.onerror = () => {
      s.remove()
      if (from !== src) URL.revokeObjectURL(from)
      if (came()) { over(); return }
      if (again) setTimeout(fetchScript, 1200, { src, size, came, lost, over }, again - 1)
      else { console.warn(`${src} is missing or damaged`); lost(); over() }
    }
    document.head.append(s)
  }

  let coming = 0
  function load() {
    if (!ready) return
    const ahead = touched || rooms.some(r => r.time >= 1) ? REACH : 0
    while (coming < 3) {
      let pick = null, turn = Infinity
      for (const r of strips) if (!r.folk && !r.far && 1.5 < turn) { turn = 1.5; pick = [r, 'folk', '-cast', FOLK] }
      for (const r of rooms) {
        if (r.sheet === 'lost' || r.far > ahead || r.gap > ALONG) continue
        const near = (r.far ? 2 + r.far * 2 : 0) + Math.abs(r.x + r.w / 2 - view.x) * 1e-6
        if (!r.sheet && near < turn) { turn = near; pick = [r, 'sheet', '', SHEET] }
        if (!r.folk && near + 1 < turn) { turn = near + 1; pick = [r, 'folk', '-cast', FOLK] }
      }
      if (!pick) return
      const [r, kind, end, size] = pick
      coming++
      r[kind] = 'coming'
      fetchScript({ src: `page/${r.name}${end}.js`, size, came: () => r[kind] !== 'coming', lost() { lose(r, kind) }, over() { coming--; load() } })
    }
  }
  function plan() {
    const hw = W / 2 / view.zoom
    for (const r of [...rooms, ...strips]) { r.gap = Math.max(0, r.x - view.x - hw, view.x - hw - r.x - r.w); r.far = r.gap / (2 * hw) }
    load()
    const open = rooms.filter(r => r.sheet === 'open')
    if (open.length <= PLACES) return
    const r = open.sort((a, b) => b.far - a.far)[0]
    if (r.far < REACH * 1.3 && r.gap < ALONG * 1.3 || r.folk === 'coming' || r.folk === 'here') return
    r.lines = r.patches = r.washes = null
    r.sheet = undefined
    r.folk = r.bare ? 'open' : undefined
    troupe.close(r)
  }
  function lose(r, kind) {
    r[kind] = 'lost'
    if (kind === 'sheet' && rooms.every(q => q.sheet === 'lost')) sorry()
  }
  function sorry() {
    if (document.getElementById('sorry')) return
    ring.remove()
    const p = document.createElement('p')
    p.id = 'sorry'
    p.textContent = 'The drawing could not be loaded. Please reload the page.'
    document.body.append(p)
  }

  const ring = document.getElementById('loading')
  let shown = 0, awaited = []
  function bloom() {
    if (!ring.isConnected) return
    const part = (kind, end) => awaited.reduce((sum, r) => sum + (r[kind] === 'open' || r[kind] === 'lost' ? 1 : come[`page/${r.name}${end}.js`] ?? 0), 0) / (awaited.length || 1)
    const all = 0.12 * (inked ? 1 : come['page/ink.js'] ?? 0) + 0.4 * part('sheet', '') + 0.48 * part('folk', '-cast')
    shown = all > 0.9999 && shown > 0.985 ? 1 : shown + (all - shown) * (calm ? 1 : 0.09)
    ring.style.setProperty('--p', shown.toFixed(4))
    ring.setAttribute('aria-valuenow', Math.round(shown * 100))
    if (rooms.some(r => r.time > 0)) ring.classList.add('aside')
    if (shown === 1) { ring.classList.add('gone'); setTimeout(() => ring.remove(), 600) } else requestAnimationFrame(bloom)
  }

  let inked = false, ready = false, number = 0, lastBorn = 0
  const api = {
    sheet(list) {
      list.forEach((r, n) => rooms.push({ ...r, y: r.y - r.sky, h: r.h + r.sky, foot: r.y, folk: r.bare ? 'open' : undefined, n, far: 0, born: 0, time: 0 }))
      edge = {
        left: Math.min(...rooms.map(r => r.x)), top: Math.min(...rooms.map(r => r.y)),
        right: Math.max(...rooms.map(r => r.x + r.w)), bottom: Math.max(...rooms.map(r => r.y + r.h))
      }
      resize()
      frameUp()
      plan()
      awaited = rooms.filter(r => !r.far)
      fetchScript({ src: 'page/ink.js', size: INK, came: () => inked, lost: sorry })
      bloom()
    },
    street(list) { list.forEach((r, i) => strips.push({ ...r, foot: r.y, n: -1 - i, street: true, far: 0, time: 1 })) },
    async ink(text) {
      inked = true
      let module, own
      try { module = await WebAssembly.compile(plain(text)); own = (await WebAssembly.instantiate(module, {})).exports } catch (e) { console.warn(e); sorry(); return }
      own.__wasm_call_ctors?.()
      troupe.use(own)
      const url = URL.createObjectURL(new Blob([`(${pen})()`], { type: 'text/javascript' }))
      const many = Math.max(2, Math.min(phone ? 4 : 8, (navigator.hardwareConcurrency || 4) - 1))
      for (let i = 0; i < many; i++) {
        const worker = new Worker(url), p = { worker, busy: 0 }
        worker.onmessage = e => heard(p, e.data)
        worker.postMessage({ do: 'start', module })
        pens.push(p)
      }
      ready = true
      load()
    },
    room(name, size, small, jpeg) {
      const r = rooms.find(q => q.name === name), a = plain(small), b = plain(jpeg)
      r.sheet = 'here'
      opener().worker.postMessage({ do: 'open', n: r.n, small: a, size, jpeg: b, w: r.w >> 1, h: r.h >> 1 }, [a.buffer, b.buffer])
    },
    cast(name, size, small) {
      const r = rooms.find(q => q.name === name) ?? strips.find(q => q.name === name), a = plain(small)
      r.folk = 'here'
      opener().worker.postMessage({ do: 'cast', n: r.n, small: a, size }, [a.buffer])
    }
  }
  Object.assign(api, {
    rooms, plain, fetchScript, walk, nearer,
    redraw() { dirty = true },
    rest(on) { resting = on; troupe.rest(on) }
  })
  const idlest = () => pens.reduce((a, b) => b.busy < a.busy ? b : a)
  const opener = () => pens[0].busy <= pens[1].busy ? pens[0] : pens[1]

  const lots = new Map()
  function heard(p, m) {
    handed = 0
    if (m.opened !== undefined) {
      const r = rooms[m.opened]
      r.lines = m.lines
      r.washes = m.washes
      const v = new DataView(m.lines.buffer)
      r.patches = []
      for (let at = 0; at + 16 <= m.lines.length;) {
        const size = v.getUint32(at, true) + 16
        r.patches.push({ at, size, x0: v.getUint16(at + 4, true), y0: v.getUint16(at + 6, true), x1: v.getUint16(at + 8, true), y1: v.getUint16(at + 10, true) })
        at += size
      }
      r.sheet = 'open'
      if (calm) r.time = 1
      return
    }
    const whose = n => rooms[n] ?? strips[-1 - n]
    if (m.cast !== undefined) {
      const r = whose(m.cast)
      troupe.open(r, m.data)
      r.folk = 'open'
      return
    }
    if (m.failed) {
      const r = whose(m.n)
      console.warn(r ? `${r.name}: ${m.why}` : m.why)
      if (m.failed === 'open') lose(r, 'sheet')
      else if (m.failed === 'cast') lose(r, 'folk')
      else if (m.failed === 'tile' || m.failed === 'cels') p.busy--
      return
    }
    p.busy--
    p.room = m.room
    dirty = true
    if (m.job !== undefined) { troupe.got(lots.get(m.job), m.pic); lots.delete(m.job); return }
    if (lots.has(m.key)) { lots.get(m.key).pic = m.made[0]; lots.delete(m.key); return }
    const t = find(m.key)
    if (!t) { m.made.forEach(b => b.close()); return }
    t.asked = false
    if (!t.more) { t.beats.forEach(b => b.close()); t.beats = [] }
    t.beats.push(...m.made)
    t.more = false
  }

  const find = key => { for (const l of levels) { const t = l.tiles.get(key); if (t) return t } }

  function level(zoom) {
    let l = levels.find(q => Math.abs(q.zoom / zoom - 1) < 1e-6)
    if (l) levels.splice(levels.indexOf(l), 1)
    else l = { zoom, tiles: new Map() }
    levels.push(l)
    handed = 0
  }

  function seen(l, ring = 0) {
    const s = T / l.zoom, hw = W / 2 / view.zoom, hh = H / 2 / view.zoom
    const x0 = Math.floor((view.x - hw) / s) - ring, x1 = Math.floor((view.x + hw) / s) + ring
    const y0 = Math.floor((view.y - hh) / s) - ring, y1 = Math.floor((view.y + hh) / s) + ring
    const list = [], now = performance.now()
    for (let iy = y0; iy <= y1; iy++) for (let ix = x0; ix <= x1; ix++) {
      const key = `${l.zoom}:${ix}:${iy}`
      let t = l.tiles.get(key)
      if (!t) {
        t = { key, ix, iy, x: ix * s, y: iy * s, beats: [], asked: false, more: false, had: [], keeper: null, with: '', used: 0 }
        t.rooms = rooms.filter(r => r.x < t.x + s && r.x + r.w > t.x && r.y < t.y + s && r.y + r.h > t.y)
        l.tiles.set(key, t)
      }
      t.used = now
      t.far = Math.hypot(t.x + s / 2 - view.x, t.y + s / 2 - view.y)
      list.push(t)
    }
    return list.sort((a, b) => a.far - b.far)
  }

  function linesUnder(r, t, zoom) {
    const s = T / zoom, x = t.x - r.x + EDGE, y = t.y - r.y + EDGE
    const mine = r.patches.filter(p => p.x1 >= x && p.y1 >= y && p.x0 <= x + s && p.y0 <= y + s)
    const data = new Uint8Array(mine.reduce((n, p) => n + p.size, 0))
    let at = 0
    for (const p of mine) { data.set(r.lines.subarray(p.at, p.at + p.size), at); at += p.size }
    return data
  }
  function washUnder(r, t, zoom) {
    let i = 0
    while (i < 3 && 2 * zoom * (2 << i) <= 1.3) i++
    const q = r.washes[i], cell = 2 << i
    const s = T / zoom
    const x0 = Math.max(0, Math.floor((t.x - r.x) / cell) - 2), y0 = Math.max(0, Math.floor((t.y - r.y) / cell) - 2)
    const x1 = Math.min(q.w, Math.ceil((t.x + s - r.x) / cell) + 2), y1 = Math.min(q.h, Math.ceil((t.y + s - r.y) / cell) + 2)
    const w = x1 - x0, h = y1 - y0
    if (w < 2 || h < 2) return null
    const data = new Uint8Array(w * h * 3)
    for (let y = 0; y < h; y++) data.set(q.data.subarray(((y0 + y) * q.w + x0) * 3, ((y0 + y) * q.w + x1) * 3), y * w * 3)
    const right = (r.x + (x1 === q.w ? r.w : x1 * cell) - t.x) * zoom
    return { data, w, h, x: (r.x + x0 * cell - t.x) * zoom, y: (r.y + y0 * cell - t.y) * zoom, each: cell * zoom, right }
  }
  const under_ = (r, t, zoom) => ({ lines: linesUnder(r, t, zoom), wash: washUnder(r, t, zoom) })
  const goods = parts => parts.flatMap(p => p.lines ? [p.lines.buffer, ...(p.wash ? [p.wash.data.buffer] : [])] : [])

  const stage = r => Math.round(r.time * 255)
  const behind = t => t.rooms.some((r, i) => r.sheet === 'open' && stage(r) !== (t.had[i] ?? 0))
  const finished = r => r.sheet === 'open' && r.time >= 1 || r.sheet === 'lost'
  const calmed = t => t.rooms.every(r => finished(r) || !r.born)

  function ask(p, l, t, beats, more) {
    const live = t.rooms.filter(r => r.sheet === 'open'), done = live.every(r => r.time >= 1), names = live.map(r => r.n).join()
    const known = t.keeper === p && t.with === names
    if (t.keeper && !known) t.keeper.worker.postMessage({ do: 'forget', key: t.key })
    const parts = live.map(r => ({ x: t.x - r.x, y: t.y - r.y, time: r.time, ...(known ? {} : under_(r, t, l.zoom)) }))
    t.keeper = done ? null : p
    t.with = names
    t.had = t.rooms.map((r, i) => r.sheet === 'open' ? stage(r) : t.had[i])
    t.asked = true
    t.more = more
    p.busy++
    p.worker.postMessage({ do: 'tile', key: t.key, x: t.x, y: t.y, zoom: l.zoom, parts, beats, keep: !done }, goods(parts))
  }
  function askSmall(p, q) {
    const { r } = q, parts = [{ x: q.x - r.x, y: q.y - r.y, time: 1, ...under_(r, q, FAR) }], key = `small ${++number}`
    q.asked = true
    lots.set(key, q)
    p.busy++
    p.worker.postMessage({ do: 'tile', key, x: q.x, y: q.y, zoom: FAR, w: q.w, h: q.h, parts, beats: [0], keep: false }, goods(parts))
  }
  function smallOf(r) {
    if (r.small) return r.small
    const w = Math.min(T, Math.ceil(r.w * FAR)), h = Math.ceil(r.h * FAR)
    r.small = []
    for (let y = 0; y < h; y += T) r.small.push({ r, x: r.x, y: r.y + y / FAR, w, h: Math.min(T, h - y), asked: false, pic: null })
    return r.small
  }

  const window_ = (more = 0) => { const w = W / 2 / view.zoom * (1 + more), h = H / 2 / view.zoom * (1 + more); return [view.x - w, view.y - h, view.x + w, view.y + h] }

  function hand(now) {
    if (!pens.length || !levels.length || pens.every(p => p.busy > 1)) return
    const l = levels[levels.length - 1], jobs = [], still = now - moved > 700
    for (const t of seen(l)) {
      if (t.asked) continue
      if (!t.beats.length) { if (!t.rooms.some(r => r.sheet !== 'open' && r.small)) jobs.push([0, t]) }
      else if (behind(t)) jobs.push([1, t])
      else if (!calm && still && t.rooms.length && t.beats.length < 3 && calmed(t)) jobs.push([2, t])
    }
    if (still || jobs.length === 0) for (const t of seen(l, 1)) if (!t.asked && !t.beats.length && t.rooms.length && t.rooms.every(finished)) jobs.push([2.2, t])
    if (!goal && held.size < 2 && now - moved > 40 || view.zoom === l.zoom) jobs.push(...troupe.wanted(l.zoom, window_(), window_(0.3), now))
    if (still) {
      for (const r of rooms) if (r.sheet === 'open' && r.time >= 1) for (const q of smallOf(r)) if (!q.asked) jobs.push([2.4, q])
      const lot = troupe.first(FAR)
      if (lot) jobs.push([2.6, lot])
    }
    jobs.sort((a, b) => a[0] - b[0])
    for (const [kind, t] of jobs) {
      const p = t.keeper ?? idlest()
      if (p.busy > 1) { if (t.keeper) continue; break }
      if (t.parts) {
        const job = ++number, { data, ...order } = troupe.order(t)
        lots.set(job, t)
        p.busy++
        p.worker.postMessage({ ...order, data, job }, [data.buffer])
      } else if (t.r) askSmall(p, t)
      else ask(p, l, t, kind === 2 ? [1, 2] : [0], kind === 2)
    }
  }

  function tidy() {
    const l = levels[levels.length - 1], list = seen(l)
    if (levels.length > 1 && list.every(t => t.beats.length)) for (const old of levels.splice(0, levels.length - 1)) clear(old)
    if (levels.length > 3) clear(levels.shift())
    const now = performance.now()
    for (const t of l.tiles.values()) if (t.beats.length > 1 && now - t.used > 1500) for (const b of t.beats.splice(1)) b.close()
    if (l.tiles.size <= TILES) return
    const spare = [...l.tiles.values()].sort((a, b) => a.used - b.used)
    for (const t of spare.slice(0, l.tiles.size - TILES)) if (!list.includes(t)) drop(l, t)
  }
  function drop(l, t) {
    if (t.keeper) t.keeper.worker.postMessage({ do: 'forget', key: t.key })
    t.beats.forEach(b => b.close())
    l.tiles.delete(t.key)
  }
  function clear(l) { for (const t of [...l.tiles.values()]) drop(l, t) }

  function paint(now) {
    screen.globalAlpha = 1
    screen.fillStyle = PAPER
    screen.fillRect(0, 0, W, H)
    const newest = levels[levels.length - 1], ready = seen(newest).every(t => t.beats.length)
    const ox = W / 2 - view.x * view.zoom, oy = H / 2 - view.y * view.zoom
    screen.imageSmoothingQuality = now - moved > 120 ? 'high' : 'low'
    screen.imageSmoothingEnabled = true
    if (!ready) for (const r of rooms) if (r.small && r.time >= 1 && r.far === 0) for (const q of r.small) if (q.pic) { const x0 = Math.round(ox + r.x * view.zoom), x1 = Math.round(ox + (r.x + r.w) * view.zoom); screen.drawImage(q.pic, 0, 0, r.w * FAR, q.h, x0, oy + q.y * view.zoom, x1 - x0, q.h / FAR * view.zoom) }
    for (const l of ready ? [newest] : levels) {
      const s = view.zoom / l.zoom, still = Math.abs(s - 1) < 1e-6
      const bx = still ? Math.round(ox) : ox, by = still ? Math.round(oy) : oy
      screen.imageSmoothingEnabled = !still
      for (const t of l.tiles.values()) {
        if (!t.beats.length) continue
        const x0 = Math.round(bx + t.ix * T * s), y0 = Math.round(by + t.iy * T * s)
        const x1 = Math.round(bx + (t.ix + 1) * T * s), y1 = Math.round(by + (t.iy + 1) * T * s)
        if (x1 <= 0 || y1 <= 0 || x0 >= W || y0 >= H) continue
        screen.drawImage(t.beats[beat % t.beats.length], x0, y0, x1 - x0, y1 - y0)
      }
    }
    const still = Math.abs(view.zoom / newest.zoom - 1) < 1e-6
    const x = still ? Math.round(ox) : ox, y = still ? Math.round(oy) : oy
    const apart = api.apart
    if (apart) {
      if (apart.canvas.width !== W || apart.canvas.height !== H) { apart.canvas.width = W; apart.canvas.height = H } else apart.clearRect(0, 0, W, H)
    }
    troupe.paint(apart ?? screen, view.zoom, x, y, window_(), still, now, calm, rooms)
    if (troupe.coming) dirty = true
    api.after?.({ x, y, zoom: view.zoom, laid: newest.zoom, dpr }, now)
  }

  function resize() {
    dpr = Math.min(devicePixelRatio || 1, 2)
    W = canvas.width = Math.round(innerWidth * dpr)
    H = canvas.height = Math.round(innerHeight * dpr)
    dirty = true
  }

  function frameUp() {
    const w = edge.right - edge.left, h = edge.bottom - edge.top
    const asked = rooms.find(r => r.name === location.hash.slice(1)), home = asked ?? rooms.find(r => r.name === 'skyfarm') ?? rooms[rooms.length >> 1]
    const top = Math.max(home.y, home.foot - 360), tall = home.y + home.h - top
    least = Math.max(W / (w * 1.02) * 0.9, 0.62 * H / h, phone ? 0.15 : 0)
    most = 2.2 * dpr
    view.zoom = Math.min(H / tall, W / (home.w * 0.985))
    view.x = home.x + home.w / 2
    view.y = H / view.zoom > tall * 1.02 ? home.y + home.h - H / view.zoom / 2 + 40 : top + tall / 2
    level(view.zoom)
  }

  const clampZoom = z => Math.min(most, Math.max(least, z))
  function clampPlace() {
    const hold = (at, from, to, half) => { const a = from + half * 0.34, b = to - half * 0.34; return a > b ? (a + b) / 2 : Math.min(b, Math.max(a, at)) }
    view.x = hold(view.x, edge.left, edge.right, W / view.zoom)
    view.y = hold(view.y, edge.top, edge.bottom, H / view.zoom)
  }
  const under = (sx, sy) => ({ x: view.x + (sx - W / 2) / view.zoom, y: view.y + (sy - H / 2) / view.zoom })
  function zoomAt(sx, sy, zoom) {
    const a = under(sx, sy)
    view.zoom = clampZoom(zoom)
    const b = under(sx, sy)
    view.x += a.x - b.x
    view.y += a.y - b.y
    clampPlace()
  }

  function grow(now) {
    const hw = W / 2 / view.zoom
    for (const r of rooms) {
      if (r.sheet !== 'open' || r.time >= 1) continue
      if (!r.born) {
        const part = Math.min(r.x + r.w, view.x + hw) - Math.max(r.x, view.x - hw)
        if (part <= 0 || part < Math.min(r.w, 2 * hw) * 0.06 && now - moved < 700) continue
        r.born = lastBorn = Math.max(now, lastBorn + 400)
        r.slow = awaited.includes(r) ? 6000 : 3200
      }
      r.time = Math.max(r.time, Math.min(1, Math.floor(Math.max(0, now - r.born) / 83) * 83 / r.slow))
    }
  }

  let before = performance.now()
  function frame(now) {
    requestAnimationFrame(frame)
    if (!levels.length) return
    const dt = Math.min(0.05, (now - before) / 1000)
    before = now
    let going = false
    if (goal) {
      const k = 1 - Math.exp(-dt * 13)
      zoomAt(goal.x, goal.y, view.zoom * Math.pow(goal.zoom / view.zoom, k))
      if (Math.abs(Math.log(goal.zoom / view.zoom)) < 0.004) { zoomAt(goal.x, goal.y, goal.zoom); goal = null }
      going = true
    }
    if (speed && !held.size) {
      view.x += speed.x * dt
      view.y += speed.y * dt
      const k = Math.exp(-dt * 4.2)
      speed.x *= k; speed.y *= k
      clampPlace()
      if (Math.hypot(speed.x, speed.y) * view.zoom < 6) speed = null
      going = true
    }
    if (going) { dirty = true; moved = now }
    const stretch = view.zoom / levels[levels.length - 1].zoom
    if (Math.abs(stretch - 1) > 1e-6 && ((!goal && held.size < 2 && now - moved > 60) || stretch > 1.6 || stretch < 0.62)) { level(view.zoom); dirty = true }
    if (now - planned > 120) { planned = now; plan() }
    grow(now)
    if (!resting && !calm && now - lastBeat > 170) { lastBeat = now; beat = (beat + 1) % 3; if (now - moved > 700) dirty = true }
    if (troupe.tick(now) !== lastTick) { lastTick = troupe.tick(now); if (troupe.size) dirty = true }
    if (now - handed > 40) { handed = now; hand(now) }
    if (dirty) { dirty = false; paint(now); tidy(); troupe.tidy(now) }
  }

  const held = new Map()
  let grip = null, pinch = null, last = null, down = null, tapped = 0
  const spot = e => ({ x: e.clientX * dpr, y: e.clientY * dpr })

  canvas.addEventListener('pointerdown', e => {
    try { canvas.setPointerCapture(e.pointerId) } catch {}
    const p = spot(e)
    held.set(e.pointerId, p)
    touched = true; speed = null; goal = null
    canvas.classList.add('held')
    if (held.size === 1) { grip = under(p.x, p.y); last = { ...p, t: performance.now(), vx: 0, vy: 0 }; down = { ...p, t: performance.now() } }
    if (held.size === 2) {
      const [a, b] = [...held.values()]
      pinch = { far: Math.hypot(a.x - b.x, a.y - b.y), zoom: view.zoom, mid: under((a.x + b.x) / 2, (a.y + b.y) / 2) }
      down = null
    }
  })
  canvas.addEventListener('pointermove', e => {
    if (!held.has(e.pointerId)) return
    const p = spot(e), now = performance.now()
    held.set(e.pointerId, p)
    if (held.size === 1 && grip) {
      const q = under(p.x, p.y)
      view.x += grip.x - q.x; view.y += grip.y - q.y
      const dt = Math.max(8, now - last.t) / 1000
      last = { ...p, t: now, vx: last.vx * 0.5 + (last.x - p.x) / view.zoom / dt * 0.5, vy: last.vy * 0.5 + (last.y - p.y) / view.zoom / dt * 0.5 }
    } else if (held.size === 2 && pinch) {
      const [a, b] = [...held.values()]
      view.zoom = clampZoom(pinch.zoom * Math.hypot(a.x - b.x, a.y - b.y) / Math.max(1, pinch.far))
      const q = under((a.x + b.x) / 2, (a.y + b.y) / 2)
      view.x += pinch.mid.x - q.x; view.y += pinch.mid.y - q.y
    }
    clampPlace()
    moved = now; dirty = true
  })
  const lift = e => {
    if (!held.has(e.pointerId)) return
    const p = held.get(e.pointerId), now = performance.now()
    held.delete(e.pointerId)
    if (held.size === 1) { const q = [...held.values()][0]; grip = under(q.x, q.y); last = { ...q, t: now, vx: 0, vy: 0 }; pinch = null }
    if (held.size === 0) {
      canvas.classList.remove('held')
      grip = pinch = null
      const still = !down || Math.hypot(p.x - down.x, p.y - down.y) < 8 * dpr
      if (down && still && now - down.t < 350) {
        if (now - tapped < 320) { goal = { x: p.x, y: p.y, zoom: clampZoom(view.zoom * 2.2) }; tapped = 0 } else tapped = now
      } else if (now - last.t < 80) speed = { x: last.vx, y: last.vy }
    }
  }
  canvas.addEventListener('pointerup', lift)
  canvas.addEventListener('pointercancel', lift)
  let sweep = null
  canvas.addEventListener('wheel', e => {
    e.preventDefault()
    touched = true; speed = null
    const p = spot(e), unit = e.deltaMode === 1 ? 33 : 1, now = performance.now()
    if (!sweep || now - sweep.t > 160) sweep = { aside: !e.ctrlKey && Math.abs(e.deltaX) > Math.abs(e.deltaY) }
    sweep.t = now
    if (sweep.aside) {
      goal = null
      view.x += e.deltaX * unit * dpr / view.zoom
      view.y += e.deltaY * unit * dpr / view.zoom
      clampPlace()
      moved = now; dirty = true
    } else goal = { x: p.x, y: p.y, zoom: clampZoom((goal ? goal.zoom : view.zoom) * Math.exp(-e.deltaY * unit * (e.ctrlKey ? 0.012 : 0.0022))) }
  }, { passive: false })
  function walk(across, down, far = 700) {
    speed = { x: (speed?.x || 0) + across * far * dpr / view.zoom, y: (speed?.y || 0) + down * far * dpr / view.zoom }
    touched = true
  }
  function nearer(by) {
    goal = { x: W / 2, y: H / 2, zoom: clampZoom((goal ? goal.zoom : view.zoom) * by) }
    touched = true
  }
  addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.target !== canvas && e.target !== document.body) return
    const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]
    const by = { '+': 1.5, '=': 1.5, '-': 1 / 1.5, _: 1 / 1.5 }[e.key]
    if (way) walk(...way); else if (by && e.target === canvas) nearer(by); else return
    e.preventDefault()
  })
  addEventListener('resize', () => {
    resize()
    if (!touched && rooms.length) { while (levels.length) clear(levels.pop()); frameUp() }
  })

  requestAnimationFrame(frame)
  return api
})()
