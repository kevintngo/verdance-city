'use strict'

const troupe = (() => {
  const BEAT = 1000 / 12
  const AHEAD = 24
  const LOT = 700000
  const GAP = 2
  const DOTS = 180
  const MOST = matchMedia('(pointer: coarse)').matches ? 16e6 : 50e6
  const FINE = 0.14, FULL = 0.24
  const casts = [], pictures = new Set()
  let ink = null, dots = 0, round = 0
  let coming = false
  let stop = null, late = 0
  let maskAt = 0, maskRoom = 0
  const cut = document.createElement('canvas').getContext('2d'), mask = document.createElement('canvas').getContext('2d')

  function open(room, data) {
    const v = new DataView(data.buffer, data.byteOffset, data.byteLength)
    const u16 = at => v.getUint16(at, true), i16 = at => v.getInt16(at, true), u32 = at => v.getUint32(at, true)
    const many = u16(0), actors = u16(2), across = u16(4), down = u16(6), trackSize = u32(8), veilSize = u32(12)
    const heads = 16, notes = heads + many * 32, tracks = notes + actors * 8, index = tracks + trackSize, veil = index + across * down * 2, body = veil + veilSize
    const cels = []
    for (let i = 0; i < many; i++) {
      const h = heads + i * 32
      cels.push({
        w: u16(h), h: u16(h + 2), ox: i16(h + 4), oy: i16(h + 6), ppm: u16(h + 8), k: 0, far: 0, cell: u16(h + 10) & 255, kind: u16(h + 10) >> 8, cw: u16(h + 12), ch: u16(h + 14),
        shade: u16(h + 18), at: body + u32(h + 20), paints: u16(h + 16) * 3, cover: u32(h + 24), lines: u32(h + 28), pics: [], slots: new Map()
      })
    }
    for (const c of cels) c.shade = c.shade ? cels[c.shade - 1] : null
    const cast = { room, data, across, actors: [], index: 0, cloth: 0, blocks: across * down, dots: veilSize / 2 }
    for (let i = 0; i < actors; i++) {
      const from = tracks + u32(notes + i * 8), many = u32(notes + i * 8 + 4), n = many & 0x7fffffff
      const a = { room, cast, n, mote: many !== n, beats: [], cels: [], lots: new Map(), late: (i * 0.618 % 1) * 1100, still: true }
      for (let b = 0; b < n; b++) {
        const t = from + b * 12, c = cels[u16(t)], far = u16(t + 10) / 1024
        for (const q of [c, c.shade]) if (q && !q.k) { q.far = far; q.k = DOTS * far / q.ppm; q.ox *= q.k; q.oy *= q.k }
        a.beats.push({ cel: c, x: u16(t + 2) / 4 - 512, y: u16(t + 4) / 4 - 512, deep: u16(t + 6) / 100, hid: u16(t + 8), size: far / c.far })
        if (!a.cels.includes(c)) a.cels.push(c)
      }
      const f = a.beats[0]
      a.still = a.beats.every(b => b.x === f.x && b.y === f.y && b.size === 1)
      a.box = [1e9, 1e9, -1e9, -1e9]
      for (const b of a.beats) for (const c of [b.cel, b.cel.shade]) if (c?.w) {
        const s = b.size
        a.box[0] = Math.min(a.box[0], b.x + c.ox * s); a.box[1] = Math.min(a.box[1], b.y + c.oy * s)
        a.box[2] = Math.max(a.box[2], b.x + (c.ox + c.w * c.k) * s); a.box[3] = Math.max(a.box[3], b.y + (c.oy + c.h * c.k) * s)
      }
      if (a.cels.some(c => Math.max(c.w, c.h) * c.k > 460)) a.late = 0
      if (room.street) {
        a.reach = [0, 0, 0, 0]
        for (const c of a.cels.flatMap(c => [c, c.shade])) if (c?.w) {
          a.reach[0] = Math.min(a.reach[0], c.ox); a.reach[1] = Math.min(a.reach[1], c.oy)
          a.reach[2] = Math.max(a.reach[2], c.ox + c.w * c.k); a.reach[3] = Math.max(a.reach[3], c.oy + c.h * c.k)
        }
      }
      cast.actors.push(a)
    }
    cast.all = { room, cast, beats: [{ x: 0, y: 0 }], cels: [...new Set(cast.actors.flatMap(a => a.cels))], lots: new Map(), still: false }
    const users = new Map()
    for (const a of cast.actors) for (const c of a.cels) users.set(c, (users.get(c) ?? 0) + 1)
    const pool = { room, cast, beats: [{ x: 0, y: 0 }], cels: [], lots: new Map(), still: false }
    for (const a of cast.actors) {
      for (const c of a.cels) if (users.get(c) > 1) { c.pool = pool; if (!pool.cels.includes(c)) pool.cels.push(c) }
      a.cels = a.cels.filter(c => !c.pool)
    }
    const cloth = new Uint16Array(veilSize / 2)
    for (let i = 0, last = 0; i < cloth.length; i++) { if (i % 1024 === 0) last = 65535; last = (last + u16(veil + i * 2)) & 65535; cloth[i] = last }
    const rows = new Uint16Array(cast.blocks)
    for (let i = 0; i < rows.length; i++) rows[i] = u16(index + i * 2)
    cast.keep = { cloth, rows }
    casts.push(cast)
  }
  function close(room) {
    const i = casts.findIndex(c => c.room === room)
    if (i < 0) return
    const [cast] = casts.splice(i, 1)
    cast.gone = true
    for (const l of [...pictures]) if (l.a.cast === cast) drop(l)
    if (cast.cloth) { ink.blood_free(cast.cloth, cast.dots * 2 || 1); ink.blood_free(cast.index, cast.blocks * 2 || 1) }
  }

  const place = data => { const n = data.length * 2, at = ink.blood_alloc(n || 1, 16) >>> 0; new Uint16Array(ink.memory.buffer, at, data.length).set(data); return at }

  function lots(a, zoom) {
    let list = a.lots.get(zoom)
    if (list) return list
    list = []
    let lot = null
    const f = a.beats[0], r = a.room
    for (const main of a.cels) for (const c of [main.shade, main]) if (c?.w) {
      const s = zoom * c.k, px = (r.x + f.x + c.ox) * zoom, py = (r.foot + f.y + c.oy) * zoom
      const fx = a.still ? px - Math.floor(px) : 0, fy = a.still ? py - Math.floor(py) : 0
      const w = Math.ceil(c.w * s + fx), h = Math.ceil(c.h * s + fy)
      if (!lot || lot.dots + w * h > LOT) list.push(lot = { a, zoom, parts: [], dots: 0, asked: false, pic: null, used: 0, round: 0 })
      const p = { c, lot, w, h, fx, fy, x: 0, y: 0 }
      lot.parts.push(p)
      lot.dots += (w + GAP) * (h + GAP)
      if (a !== a.cast.all) c.slots.set(zoom, p)
    }
    for (const l of list) {
      const wide = Math.max(Math.ceil(Math.sqrt(l.dots) * 1.1), ...l.parts.map(p => p.w + GAP))
      let x = 0, y = 0, row = 0
      for (const p of l.parts) {
        if (x + p.w + GAP > wide) { x = 0; y += row; row = 0 }
        p.x = x; p.y = y
        x += p.w + GAP; row = Math.max(row, p.h + GAP)
      }
      l.w = wide; l.h = y + row
    }
    a.lots.set(zoom, list)
    return list
  }
  function lotOf(a, zoom, c) {
    let p = c.slots.get(zoom)
    if (!p) { lots(c.pool ?? a, zoom); p = c.slots.get(zoom) }
    return p.lot
  }

  function order(lot) {
    lot.asked = true
    const from = lot.a.cast.data, data = new Uint8Array(lot.parts.reduce((n, { c }) => n + c.paints + c.cover + c.lines, 0))
    let at = 0
    const list = lot.parts.map(({ c, x, y, w, h, fx, fy }) => {
      const n = c.paints + c.cover + c.lines
      data.set(from.subarray(c.at, c.at + n), at)
      at += n
      return { x, y, w, h, fx, fy, zoom: lot.zoom * c.k, paints: c.paints, cover: c.cover, lines: c.lines, cw: c.cw, ch: c.ch, cell: c.cell, kind: c.kind }
    })
    return { do: 'cels', w: lot.w, h: lot.h, list, data }
  }
  function got(lot, pic) {
    lot.asked = false
    if (lot.a.cast.gone) { pic.close(); return }
    lot.pic = pic
    lot.used = performance.now()
    dots += lot.w * lot.h
    pictures.add(lot)
    for (const p of lot.parts) p.c.pics.push(p)
  }
  function drop(lot) {
    dots -= lot.w * lot.h
    pictures.delete(lot)
    lot.pic.close()
    lot.pic = null
    for (const p of lot.parts) p.c.pics.splice(p.c.pics.indexOf(p), 1)
  }
  function tidy(now) {
    if (dots <= MOST) return
    for (const l of [...pictures].sort((p, q) => p.used - q.used)) {
      if (dots <= MOST * 0.8) break
      if (l.a !== l.a.cast.all && now - l.used > 400) drop(l)
    }
  }

  const tick = now => stop ?? Math.floor(now / BEAT) - late
  const meets = (r, q, x, y, box) => r.x + x + q[0] < box[2] && r.x + x + q[2] > box[0] && r.foot + y + q[1] < box[3] && r.foot + y + q[3] > box[1]
  function on(a, box, t, ahead = 0) {
    if (!a.reach) return meets(a.room, a.box, 0, 0, box)
    const b = a.beats[t % a.n]
    if (meets(a.room, a.reach, b.x, b.y, box)) return true
    if (!ahead) return false
    const c = a.beats[(t + ahead) % a.n]
    return meets(a.room, a.reach, c.x, c.y, box)
  }
  const near = (cast, box) => cast.room.x < box[2] && cast.room.x + cast.room.w > box[0]

  function wanted(zoom, box, wide, now) {
    const jobs = [], t = tick(now)
    round++
    for (const cast of casts) {
      if (!near(cast, wide)) continue
      for (const a of cast.actors) {
        if (!on(a, wide, t, AHEAD) || a.mote && zoom < FINE) continue
        const soon = on(a, box, t) ? 0 : 1.6
        let last = null
        for (let j = 0; j < (stop === null ? Math.min(AHEAD, a.n) : 1); j++) {
          const c = a.beats[(t + j) % a.n].cel
          if (c === last) continue
          last = c
          for (const q of [c, c.shade]) if (q?.w) {
            const lot = lotOf(a, zoom, q)
            lot.used = now
            if (lot.pic || lot.asked || lot.round === round) continue
            lot.round = round
            jobs.push([soon + (j < 2 ? 0.5 : 1.5), lot])
          }
        }
      }
    }
    return jobs
  }
  function first(zoom) {
    for (const cast of casts) if (cast.room.time >= 1) for (const l of lots(cast.all, zoom)) if (!l.pic && !l.asked) return l
    return null
  }

  function best(c, zoom) {
    let b = null, far = 1e9
    for (const p of c.pics) { const d = Math.abs(Math.log(p.lot.zoom / zoom)); if (d < far) { far = d; b = p } }
    return b
  }

  function scratch(p) {
    for (const q of [cut.canvas, mask.canvas]) if (q.width < p.w || q.height < p.h) { q.width = Math.max(q.width, p.w); q.height = Math.max(q.height, p.h) }
    cut.globalAlpha = 1
    cut.globalCompositeOperation = 'copy'
    cut.drawImage(p.lot.pic, p.x, p.y, p.w, p.h, 0, 0, p.w, p.h)
  }

  function veiled(cast, p, b, shade) {
    if (!cast.cloth) { cast.cloth = place(cast.keep.cloth); cast.index = place(cast.keep.rows); cast.keep = null }
    const n = p.w * p.h * 4
    if (n > maskRoom) { if (maskAt) ink.blood_free(maskAt, maskRoom); maskRoom = n * 2; maskAt = ink.blood_alloc(maskRoom, 16) >>> 0; new Uint8Array(ink.memory.buffer, maskAt, maskRoom).fill(0) }
    const each = b.size / p.lot.zoom
    ink.ink_hide(maskAt, n, p.w, p.h, each, b.x + p.c.ox * b.size - p.fx * each, b.y + p.c.oy * b.size - p.fy * each, b.y, b.deep, shade ? 1 : 0, cast.index, cast.blocks, cast.cloth, cast.dots, cast.across)
    mask.putImageData(new ImageData(new Uint8ClampedArray(ink.memory.buffer, maskAt, n).slice(), p.w, p.h), 0, 0)
    cut.globalCompositeOperation = 'destination-out'
    cut.drawImage(mask.canvas, 0, 0, p.w, p.h, 0, 0, p.w, p.h)
  }

  function lay(screen, cast, a, b, c, shade, zoom, ox, oy, still, now) {
    const hid = (shade ? b.hid >> 2 : b.hid) & 3
    if (hid === 2 || !c.w) return true
    const p = best(c, zoom)
    if (!p) return false
    const s = zoom / p.lot.zoom * b.size
    p.lot.used = now
    let x = ox + (a.room.x + b.x + c.ox * b.size) * zoom - p.fx * s, y = oy + (a.room.foot + b.y + c.oy * b.size) * zoom - p.fy * s
    if (still && a.still) { x = Math.round(x); y = Math.round(y) }
    const dim = shade ? 0 : (b.hid >> 4 & 7) / 7
    if (hid === 1 && ink || dim) {
      scratch(p)
      if (dim) { cut.globalCompositeOperation = 'source-atop'; cut.globalAlpha = 0.22 * dim; cut.fillStyle = '#2a2150'; cut.fillRect(0, 0, p.w, p.h); cut.globalAlpha = 1 }
      if (hid === 1 && ink) veiled(cast, p, b, shade)
      screen.drawImage(cut.canvas, 0, 0, p.w, p.h, x, y, p.w * s, p.h * s)
    } else screen.drawImage(p.lot.pic, p.x, p.y, p.w, p.h, x, y, p.w * s, p.h * s)
    return true
  }

  function paved(places, x, now, calm) {
    const r = places.find(r => x >= r.x && x < r.x + r.w)
    if (!r) return null
    if (r.time < 1) return 0
    r.paved ??= now
    const here = calm ? 1 : Math.min(1, (now - r.paved) / 600)
    if (here < 1) coming = true
    return here
  }
  function street(places, zoom, ox, oy, box) {
    const all = new Path2D()
    for (const r of places) {
      if (!r.skirt || r.x > box[2] || r.x + r.w < box[0]) continue
      if (!r.floor) {
        const s = r.skirt, p = r.floor = new Path2D(), low = r.y + r.h + 60
        p.moveTo(r.x, low)
        for (let i = 0; i < s.length; i += 2) { p.lineTo(r.x + s[i], r.foot + s[i + 1]); p.lineTo(r.x + (s[i + 2] ?? r.w), r.foot + s[i + 1]) }
        p.lineTo(r.x + r.w, low)
        p.closePath()
      }
      all.addPath(r.floor, { a: zoom, d: zoom, e: ox, f: oy })
    }
    return all
  }

  function paint(screen, zoom, ox, oy, box, still, now, calm, places) {
    const t = tick(now)
    coming = false
    screen.imageSmoothingEnabled = true
    for (const cast of casts) {
      const r = cast.room
      if (r.street || r.time < 1 || !near(cast, box)) continue
      r.full ??= now
      const list = []
      for (const a of cast.actors) {
        if (!on(a, box, t) || a.mote && zoom < FINE) continue
        const b = a.beats[t % a.n], seen = a.mote ? Math.min(1, (zoom - FINE) / (FULL - FINE)) : 1, here = calm ? 1 : Math.min(1, Math.max(0, (now - r.full - a.late) / 600))
        if (here < 1) coming = true
        if (here > 0) list.push([a, b, here * seen])
      }
      list.sort((p, q) => q[1].deep - p[1].deep)
      for (const [a, b, here] of list) if (b.cel.shade) { screen.globalAlpha = here; lay(screen, cast, a, b, b.cel.shade, true, zoom, ox, oy, still, now) }
      for (const [a, b, here] of list) { screen.globalAlpha = here; lay(screen, cast, a, b, b.cel, false, zoom, ox, oy, still, now) }
      screen.globalAlpha = 1
    }
    const list = []
    for (const cast of casts) if (cast.room.street) for (const a of cast.actors) {
      if (!on(a, box, t)) continue
      const b = a.beats[t % a.n], x = a.room.x + b.x, p = paved(places, x - 70, now, calm), q = paved(places, x + 70, now, calm)
      const here = ((p ?? q ?? 1) + (q ?? p ?? 1)) / 2
      if (here > 0) list.push([a, b, here])
    }
    if (!list.length) return
    list.sort((p, q) => q[1].deep - p[1].deep)
    screen.save()
    screen.clip(street(places, zoom, ox, oy, box))
    for (const [a, b, here] of list) if (b.cel.shade) { screen.globalAlpha = here; lay(screen, a.cast, a, b, b.cel.shade, true, zoom, ox, oy, still, now) }
    screen.restore()
    for (const [a, b, here] of list) { screen.globalAlpha = here; lay(screen, a.cast, a, b, b.cel, false, zoom, ox, oy, still, now) }
    screen.globalAlpha = 1
  }

  return {
    open, close, wanted, first, order, got, tidy, paint, tick,
    use(instance) { ink = instance },
    get size() { return casts.length },
    get coming() { return coming && stop !== null },
    rest(on) {
      const at = Math.floor(performance.now() / BEAT)
      if (on) stop ??= at - late
      else if (stop !== null) { late = at - stop; stop = null }
    }
  }
})()
