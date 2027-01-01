'use strict'

function panel({ panel: markup, styles }) {
  const root = document.documentElement, button = document.getElementById('open'), form = document.getElementById('panel'), say = document.getElementById('say')
  const KEPT = 'verdance styles', calm = matchMedia('(prefers-reduced-motion: reduce)').matches
  form.innerHTML = markup
  const field = form.elements, asked = new URLSearchParams(location.search)

  let kept = {}
  try { kept = JSON.parse(localStorage.getItem(KEPT)) ?? {} } catch {}
  field.moving.checked = kept.moving ?? !calm
  for (const [name, value] of Object.entries({ ...kept, ...Object.fromEntries(asked) })) {
    const f = field[name]
    if (f?.type === 'range') { if (isFinite(value)) f.value = value }
    else if (f instanceof RadioNodeList && [...f].some(r => r.value === value)) f.value = value
  }

  let told = 0
  function tell() {
    clearTimeout(told)
    if (glass.broken) say.textContent = `${styles[field.style.value].label} does not work in this browser, so here is the drawing itself.`
    else if (glass.busy) { say.textContent = `Getting ${styles[field.style.value].label.toLowerCase()} ready`; told = setTimeout(tell, 120) }
    else say.textContent = ''
  }
  function take() {
    const n = name => +field[name].value, now = { style: field.style.value, mood: field.mood.value, moving: field.moving.checked }, { paper, ink } = styles[now.style]
    for (const f of form.querySelectorAll('[type=range]')) {
      now[f.name] = +f.value
      f.previousElementSibling.textContent = f.min < 0 ? f.value.replace('-', '\u2212') : `${f.value}%`
      f.setAttribute('aria-valuetext', f.previousElementSibling.textContent)
    }
    field.strength.disabled = field.weather.disabled = now.style === 'drawn'
    root.style.setProperty('--paper', paper)
    root.style.setProperty('--ink', ink)
    document.querySelector('meta[name=theme-color]').content = now.style === 'drawn' ? '#efe6d3' : paper
    town.rest(!now.moving)
    glass.lay({ style: now.style, mood: now.mood, moving: now.moving && !calm, strength: n('strength') / 100, weather: n('weather') / 100, pens: n('pens') / 100, turn: [n('warmth') / 100, n('brightness') / 180, n('contrast') / 100, n('color') / 100] })
    try { localStorage.setItem(KEPT, JSON.stringify(now)) } catch {}
    clearTimeout(told)
    told = setTimeout(tell, 350)
  }

  function open(on) {
    if (on && !glass.able()) {
      form.querySelectorAll('.styles, .moods, .adjust').forEach(part => { part.hidden = true })
      form.querySelector('details:not([hidden])').open = true
    }
    form.hidden = !on
    button.setAttribute('aria-expanded', on)
  }
  button.addEventListener('click', () => open(form.hidden))
  form.addEventListener('submit', e => e.preventDefault())
  form.addEventListener('input', take)
  form.addEventListener('reset', () => setTimeout(() => { take(); say.textContent = 'Everything is back as it was drawn' }))
  form.addEventListener('click', ({ target: { name, value } }) => {
    if (name === 'close') { open(false); button.focus() }
    if (name !== 'way') return
    if (value === 'Closer' || value === 'Farther') town.nearer(value === 'Closer' ? 1.5 : 1 / 1.5)
    else town.walk(...{ Left: [-1, 0], Right: [1, 0], Up: [0, -1], Down: [0, 1] }[value], 1500)
  })
  addEventListener('keydown', e => { if (e.key === 'Escape' && !form.hidden) { open(false); button.focus() } })
  button.hidden = false
  take()
}
