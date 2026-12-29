// Search, copying, the menu on a phone, and light or dark. Without it, every page can still be read.
const $ = (selector) => document.querySelector(selector)
const root = document.documentElement
root.classList.add('js')

// The menu on a phone
const header = $('header'), menuButton = $('.menu-button')
const showMenu = (open) => {
  header.classList.toggle('open', open)
  menuButton.setAttribute('aria-expanded', String(open))
  menuButton.textContent = open ? 'Close' : 'Menu'
}
menuButton.hidden = false
menuButton.addEventListener('click', () => showMenu(!header.classList.contains('open')))
// In the menu at the side, the current page can be far down.
const current = $('#menu nav [aria-current]')
if (current && header.scrollHeight > header.clientHeight && current.offsetTop > header.clientHeight - 80) header.scrollTop = current.offsetTop - header.clientHeight / 2

// Light or dark: the same choice, and the same place for it, as in the app
const theme = $('.theme'), dark = matchMedia('(prefers-color-scheme: dark)')
const isDark = () => (root.dataset.theme ? root.dataset.theme === 'dark' : dark.matches)
const nameTheme = () => { theme.textContent = isDark() ? 'Light' : 'Dark' }
theme.hidden = false
theme.addEventListener('click', () => {
  root.dataset.theme = isDark() ? 'light' : 'dark'
  try { localStorage.setItem('theme', root.dataset.theme) } catch { /* Then it is for this page only. */ }
  nameTheme()
})
dark.addEventListener('change', nameTheme)
nameTheme()

// Copy
if (navigator.clipboard) for (const button of document.querySelectorAll('.copy')) {
  button.hidden = false
  button.addEventListener('click', async () => {
    const done = await navigator.clipboard.writeText(button.parentElement.querySelector('code').textContent).then(() => 'Copied', () => 'Not copied')
    button.textContent = done
    setTimeout(() => { button.textContent = 'Copy' }, 2000)
  })
}

// Lea and Marco
const book = $('.book')
if (book) {
  $('.switch').hidden = false
  for (const button of document.querySelectorAll('.switch button')) button.addEventListener('click', () => {
    const { as } = button.dataset
    book.dataset.as = as
    for (const other of document.querySelectorAll('.switch button')) other.setAttribute('aria-pressed', String(other === button))
    $('.lea-note').hidden = as !== 'lea'
    $('.marco-note').hidden = as !== 'marco'
  })
}

// Search. The words are fetched when somebody first wants them.
const input = $('#search'), found = $('#found')
let entries
const load = () => (entries ??= fetch('search.json').then((answer) => answer.json()).catch(() => { entries = undefined; return null }))
const fold = (text) => text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
const element = (name, ...children) => { const e = document.createElement(name); e.append(...children); return e }

/** Every word has to be there. In a name it counts most, at the beginning of a word more than inside one. */
function score(entry, words) {
  const name = fold(entry.name), page = fold(entry.page), text = fold(entry.text)
  let sum = 0
  for (const word of words) {
    const begins = (where) => (` ${where}`.match(/[^\p{L}\p{N}]?\p{L}/u) && new RegExp(`(^|[^\\p{L}\\p{N}])${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'u').test(where))
    const worth = begins(name) ? 12 : name.includes(word) ? 6 : begins(page) ? 4 : begins(text) ? 3 : text.includes(word) ? 1 : 0
    if (!worth) return 0
    sum += worth
  }
  return sum
}
/** A little of the text around the first word, with the word marked. */
function around(text, word) {
  const at = fold(text).indexOf(word)
  // Folding can change the length. Then the words cannot be marked in the right place.
  if (at < 0 || fold(text).length !== text.length) return [text.slice(0, 90)]
  const from = Math.max(0, at - 30)
  return [`${from ? '… ' : ''}${text.slice(from, at)}`, element('mark', text.slice(at, at + word.length)), text.slice(at + word.length, at + word.length + 60)]
}
async function search() {
  const words = fold(input.value).split(/\s+/).filter(Boolean)
  if (!words.length || input.value.trim().length < 2) return found.replaceChildren()
  const all = await load()
  if (!all) return found.replaceChildren(element('p', 'The search could not be loaded. Try again.'))
  const best = all.map((entry) => [score(entry, words), entry]).filter(([points]) => points).sort((a, b) => b[0] - a[0]).slice(0, 8)
  if (!best.length) return found.replaceChildren(element('p', 'Nothing found. Try another word.'))
  const list = element('ul')
  for (const [, entry] of best) {
    const a = element('a', element('b', entry.name), element('span', ...(entry.name === entry.page ? [] : [`${entry.page}: `]), ...around(entry.text, words[0])))
    a.href = entry.to
    a.addEventListener('click', () => { input.value = ''; found.replaceChildren(); showMenu(false) })
    list.append(element('li', a))
  }
  found.replaceChildren(list)
}
$('.search').hidden = false
input.addEventListener('focus', load, { once: true })
input.addEventListener('input', search)
input.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') found.querySelector('a')?.click()
  if (event.key === 'Escape') { input.value = ''; found.replaceChildren() }
})
document.addEventListener('keydown', (event) => {
  if (event.key !== '/' || event.target.closest('input, textarea')) return
  event.preventDefault()
  showMenu(true)
  input.focus()
})
