// Search, filter, copying, the menu on a phone, and light or dark. Without it, every page can still be read.
const $ = (selector, within = document) => within.querySelector(selector)
const $$ = (selector, within = document) => [...within.querySelectorAll(selector)]
const root = document.documentElement
const element = (name, ...children) => { const e = document.createElement(name); e.append(...children); return e }
const fold = (text) => text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')

// The menu on a phone
const menu = $('#menu'), menuButton = $('.menu-button')
const showMenu = (open) => {
  menu.hidden = !open
  menuButton.setAttribute('aria-expanded', String(open))
  menuButton.textContent = open ? 'Close' : 'Menu'
}
menuButton.hidden = false
menuButton.addEventListener('click', () => showMenu(menu.hidden))

// Light or dark: the same choice, and the same place for it, as in the app
const dark = matchMedia('(prefers-color-scheme: dark)')
const isDark = () => (root.dataset.theme ? root.dataset.theme === 'dark' : dark.matches)
const nameTheme = () => { for (const button of $$('.theme')) button.textContent = isDark() ? 'Light' : 'Dark' }
for (const button of $$('.theme')) {
  button.hidden = false
  button.addEventListener('click', () => {
    root.dataset.theme = isDark() ? 'light' : 'dark'
    try { localStorage.setItem('theme', root.dataset.theme) } catch { /* Then it is for this page only. */ }
    nameTheme()
  })
}
dark.addEventListener('change', nameTheme)
nameTheme()

// Copy
if (navigator.clipboard) for (const button of $$('.copy')) {
  button.hidden = false
  button.addEventListener('click', async () => {
    button.textContent = await navigator.clipboard.writeText($('code', button.parentElement).textContent).then(() => 'Copied', () => 'Not copied')
    setTimeout(() => { button.textContent = 'Copy' }, 2000)
  })
}

/** Buttons of which one is chosen. */
function choice(group, key, choose) {
  if (!group) return
  group.hidden = false
  const buttons = $$('button', group)
  const set = (value) => {
    for (const button of buttons) button.setAttribute('aria-pressed', String(button.dataset[key] === value))
    choose(value)
  }
  for (const button of buttons) button.addEventListener('click', () => set(button.dataset[key]))
  set(buttons[0].dataset[key])
}
choice($('.switch'), 'as', (as) => {
  $('.book').dataset.as = as
  $('.lea-note').hidden = as !== 'lea'
  $('.marco-note').hidden = as !== 'marco'
})
choice($('.choose'), 'way', (chosen) => { for (const way of $$('.way')) way.hidden = way.id !== chosen })

// Long lists: only the lines with these words, under their headings
const filter = $('#filter')
if (filter) {
  const box = filter.parentElement, parts = $$('article > *').filter((e) => e.tagName !== 'H1' && e !== box)
  const lines = $$('article tbody tr'), said = $('p', box)
  const words = new Map(lines.map((line) => [line, fold(line.textContent)]))
  const run = () => {
    const wanted = fold(filter.value).split(/\s+/).filter(Boolean)
    let count = 0
    for (const line of lines) {
      line.hidden = !wanted.every((word) => words.get(line).includes(word))
      if (!line.hidden) count++
    }
    const waiting = []
    for (const part of parts) {
      const depth = /^H([2-6])$/.exec(part.tagName)?.[1]
      part.hidden = wanted.length > 0 && !$('tbody tr:not([hidden])', part)
      if (depth) {
        while (waiting.length && waiting.at(-1)[0] >= depth) waiting.pop()
        waiting.push([depth, part])
      } else if (!part.hidden) for (const [, heading] of waiting) heading.hidden = false
    }
    said.textContent = !wanted.length ? '' : count ? `${count} of ${lines.length}` : 'Nothing here. Try another word, or search all pages with /.'
  }
  box.hidden = false
  root.classList.add('has-filter')
  filter.addEventListener('input', run)
  filter.addEventListener('keydown', (event) => { if (event.key === 'Escape') { filter.value = ''; run() } })
  // A link to a line that is filtered away brings it back.
  addEventListener('hashchange', () => {
    const target = document.getElementById(decodeURIComponent(location.hash.slice(1)))
    if (target?.closest('[hidden]')) { filter.value = ''; run(); target.scrollIntoView() }
  })
}

// On this page: where you are
const places = $$('.toc a').map((a) => [a, document.getElementById(decodeURIComponent(a.hash.slice(1)))])
if (places.length) {
  const top = parseFloat(getComputedStyle(root).scrollPaddingTop) + 30
  const mark = () => {
    const atEnd = innerHeight + scrollY >= root.scrollHeight - 4
    const [now] = (atEnd ? places.filter(([, h]) => h.getBoundingClientRect().top < innerHeight) : places.filter(([, h]) => h.getBoundingClientRect().top < top)).at(-1) ?? []
    for (const [a] of places) if (a === now) a.setAttribute('aria-current', 'location'); else a.removeAttribute('aria-current')
  }
  addEventListener('scroll', mark, { passive: true })
  mark()
}
for (const a of $$('.toc-small a')) a.addEventListener('click', () => { $('.toc-small').open = false })

// Search over all pages. The words are fetched when somebody first opens it.
const finder = $('.finder'), input = $('#search'), found = $('#found'), count = $('#count'), often = $('#often')
let entries
const load = () => (entries ??= fetch('search.json').then((answer) => answer.json()).catch(() => { entries = undefined; return null }))
/** People ask in sentences. These words say nothing about what they look for. */
const EMPTY = new Set('a an and are can do does for how i in is it my of on or the to what when where which why with'.split(' '))
/** Other words for the same thing. */
const SAME = [
  ['password', 'passwort', 'passphrase'], ['forgot', 'forgotten', 'lost', 'reset'], ['delete', 'remove', 'uninstall', 'erase', 'wipe'], ['move', 'migrate', 'transfer'], ['phone', '2fa', 'mfa', 'totp', 'authenticator'],
  ['version', 'update', 'upgrade'], ['backup', 'dump', 'export'], ['restore', 'back', 'recover'], ['proxy', 'nginx', 'traefik', 'caddy'], ['mail', 'email', 'smtp'], ['break-in', 'hacked', 'hack', 'stolen', 'attack'],
  ['setting', 'settings', 'config', 'configuration', 'env', 'option'], ['install', 'setup', 'start'], ['route', 'endpoint', 'rest'], ['table', 'schema', 'model'], ['test', 'tests', 'vitest', 'playwright'], ['language', 'translation', 'german', 'i18n'],
  ['https', 'ssl', 'tls', 'certificate'], ['private', 'privacy', 'hidden'], ['stop', 'shutdown', 'quit'], ['image', 'images', 'docker'], ['login', 'signin', 'session', 'cookie'],
]
const others = (word) => SAME.filter((group) => group.includes(word)).flat().filter((other) => other !== word)
const begins = (where, word) => {
  for (let at = where.indexOf(word); at >= 0; at = where.indexOf(word, at + 1)) if (at === 0 || !/[\p{L}\p{N}]/u.test(where[at - 1])) return true
  return false
}

/** Each word counts most in a name, more at the beginning of a word than inside one. */
function score(entry, words, needAll) {
  entry.folded ??= [fold(`${entry.name} ${entry.also ?? ''}`), fold(entry.where), fold(entry.text)]
  const [name, where, text] = entry.folded
  let sum = 0
  for (const word of words) {
    const worth = (w) => (begins(name, w) ? 12 : name.includes(w) ? 6 : begins(where, w) ? 4 : begins(text, w) ? 3 : text.includes(w) ? 1 : 0)
    const best = Math.max(worth(word), ...others(word).map((other) => (begins(name, other) ? 8 : begins(text, other) ? 1.5 : 0)))
    if (!best && needAll) return 0
    sum += best
  }
  if (!sum) return 0
  // The whole name typed. Otherwise an explanation comes before a single line of a list.
  return sum + (name.trim() === words.join(' ') ? 20 : 0) + (entry.line ? 0 : 5) + (entry.page ? 3 : 0)
}
/** The text with the words marked. Folding can change the length, then nothing is marked. */
function marked(text, words, length = 1e9) {
  const low = fold(text), first = words.map((word) => low.indexOf(word)).filter((at) => at >= 0).sort((a, b) => a - b)[0]
  if (low.length !== text.length || first === undefined) return [text.length > length ? `${text.slice(0, length)} …` : text]
  const from = text.length > length && first > 40 ? text.lastIndexOf(' ', first - 25) + 1 : 0
  const parts = from ? ['… '] : []
  let at = from
  const end = Math.min(text.length, from + length)
  while (at < end) {
    const next = words.map((word) => [low.indexOf(word, at), word]).filter(([where]) => where >= 0 && where < end).sort((a, b) => a[0] - b[0] || b[1].length - a[1].length)[0]
    if (!next) break
    parts.push(text.slice(at, next[0]), element('mark', text.slice(next[0], next[0] + next[1].length)))
    at = next[0] + next[1].length
  }
  parts.push(text.slice(at, Math.max(at, end)), ...(end < text.length ? [' …'] : []))
  return parts
}
async function search() {
  const typed = fold(input.value).replace(/[?!,]/g, ' ').split(/\s+/).filter(Boolean)
  const words = typed.some((word) => !EMPTY.has(word)) ? typed.filter((word) => !EMPTY.has(word)) : typed
  const isEmpty = words.join('').length < 2
  often.hidden = !isEmpty
  if (isEmpty) { count.textContent = ''; return found.replaceChildren() }
  const asked = input.value, all = await load()
  if (asked !== input.value) return
  if (!all) { count.textContent = 'The search could not be loaded. Try again.'; return found.replaceChildren() }
  const rank = (needAll) => all.map((entry) => [score(entry, words, needAll), entry]).filter(([points]) => points).sort((a, b) => b[0] - a[0])
  let best = rank(true)
  if (!best.length) best = rank(false)
  count.textContent = best.length ? `${best.length} found${best.length > 12 ? ', the best 12' : ''}` : 'Nothing found. Try another word, or choose from the menu.'
  often.hidden = best.length > 0
  const list = element('ul')
  for (const [, entry] of best.slice(0, 12)) {
    const name = element(entry.code ? 'code' : 'b', ...marked(entry.name, words))
    const a = element('a', name, element('span', entry.where), ...(entry.text ? [element('p', ...marked(entry.text, words, 110))] : []))
    a.lastChild.classList.toggle('text', !!entry.text)
    a.href = entry.to
    list.append(element('li', a))
  }
  found.replaceChildren(list)
}
const open = () => { showMenu(false); finder.showModal(); input.select(); load() }
for (const button of $$('.find')) { button.hidden = false; button.addEventListener('click', open) }
$('.close').addEventListener('click', () => finder.close())
finder.addEventListener('click', (event) => { if (event.target === finder || event.target.closest('a')) finder.close() })
input.addEventListener('input', search)
finder.addEventListener('keydown', (event) => {
  const links = $$('a', finder).filter((a) => a.offsetParent)
  const at = links.indexOf(document.activeElement)
  if (event.key === 'Enter' && document.activeElement === input) { event.preventDefault(); if (!often.offsetParent) links[0]?.click() }
  if (event.key === 'ArrowDown') { event.preventDefault(); links[Math.min(at + 1, links.length - 1)]?.focus() }
  if (event.key === 'ArrowUp') { event.preventDefault(); if (at > 0) links[at - 1].focus(); else input.focus() }
})
document.addEventListener('keydown', (event) => {
  const wants = (event.key === '/' && !event.target.closest('input, textarea')) || (event.key.toLowerCase() === 'k' && (event.metaKey || event.ctrlKey))
  if (!wants || finder.open) return
  event.preventDefault()
  open()
})
