// The documentation as a website: node site/build.mjs [--serve]. The texts stay in docs/, readable on GitHub as they are.
// Everything is by hand but the reading of Markdown, which has too many corners for that.
import { createReadStream, cpSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { Marked } from 'marked'
import { INSIDE, LISTS, PARTS, QUESTIONS } from './pages.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(here, '..')
const REPOSITORY = 'https://github.com/lucio-orlando/rappenspalter'
const NAME = 'Rappenspalter'
export const PORT = 4740

const read = (file) => readFileSync(path.join(root, file), 'utf8')
const escape = (text) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
/** The text without its tags. What comes out is escaped again wherever it goes into a page. */
const plain = (html) => html.split('<').map((part, i) => (i ? part.slice(part.indexOf('>') + 1) : part)).join('').replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&quot;', '"').replaceAll('&#39;', "'").replaceAll('&amp;', '&')
/** The same names as on GitHub, so that a link works in both places. */
const slugOf = (text) => text.toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').trim().replace(/\s/g, '-')

const inMenu = PARTS.flatMap((part) => part.groups.flatMap((group) => group.pages.map(([slug, file, name]) => ({ slug, file, name, part: part.title }))))
const pages = [...inMenu, ...INSIDE.map(([slug, file, name, belongsTo]) => ({ slug, file, name, belongsTo }))]
const bySource = new Map(pages.map((page) => [page.file, page]))

/** Reads one page. Links to other pages become links on the site, links to code lead to GitHub. */
function render(page, problems, pictures) {
  const headings = [], links = [], rows = [], used = new Map()
  let tables = 0
  const idOf = (text) => {
    const base = slugOf(text), before = used.get(base) ?? 0
    used.set(base, before + 1)
    return before ? `${base}-${before}` : base
  }
  const to = (href) => {
    if (/^(https?:|mailto:)/.test(href)) return href
    const [target, hash = ''] = href.split('#')
    const file = target ? path.posix.normalize(path.posix.join(path.posix.dirname(page.file), decodeURI(target))) : page.file
    const other = bySource.get(file)
    if (other) {
      if (hash) links.push([other, hash])
      return `${other === page ? '' : `${other.slug}.html`}${hash && `#${hash}`}` || `${other.slug}.html`
    }
    if (!existsSync(path.join(root, file))) problems.push(`${page.file} links to ${href}, which does not exist`)
    return `${REPOSITORY}/${statSync(path.join(root, file), { throwIfNoEntry: false })?.isDirectory() ? 'tree' : 'blob'}/main/${file}${hash && `#${hash}`}`
  }
  const marked = new Marked({
    renderer: {
      heading({ tokens, depth }) {
        const inner = this.parser.parseInline(tokens), text = plain(inner), id = idOf(text)
        headings.push({ id, text, depth })
        if (depth === 1) return `<h1 id="${id}">${inner}</h1>\n`
        // A step gets its number in a square, like the one that marks the page in the menu.
        const shown = inner.replace(/^(\d+)\. /, '<span class="step">$1<span class="unseen">.</span></span> ')
        return `<h${depth} id="${id}"><a class="anchor" href="#${id}">${shown}</a></h${depth}>\n`
      },
      codespan({ text }) {
        const [, method, rest] = /^(GET|POST|PUT|DELETE) (\/.*)$/.exec(text) ?? []
        return `<code>${method ? `<b class="${method.toLowerCase()}">${method}</b> ${escape(rest)}` : escape(text)}</code>`
      },
      // As on GitHub: > [!TIP], > [!NOTE] or > [!WARNING]
      blockquote({ tokens }) {
        const html = this.parser.parse(tokens)
        const [, kind] = /^<p>\[!(TIP|NOTE|WARNING)\]/.exec(html) ?? []
        if (!kind) return `<blockquote>${html}</blockquote>\n`
        return `<div class="note ${kind.toLowerCase()}"><p class="note-name">${{ TIP: 'Tip', NOTE: 'Good to know', WARNING: 'Careful' }[kind]}</p>${html.replace(/^<p>\[![A-Z]+\]\s*/, '<p>')}</div>\n`
      },
      link({ href, tokens }) {
        return `<a href="${escape(to(href))}">${this.parser.parseInline(tokens)}</a>`
      },
      image({ href, text }) {
        const file = path.posix.join(path.posix.dirname(page.file), href)
        pictures.add(file)
        return `<img src="img/${path.posix.basename(file)}" alt="${escape(text)}" loading="lazy">`
      },
      code({ text, lang }) {
        if (lang === 'mermaid') {
          const drawing = `site/${page.slug}.svg`
          if (existsSync(path.join(root, drawing))) return `<div class="wide drawing" tabindex="0" role="region" aria-label="Drawing">${read(drawing)}</div>`
          problems.push(`${page.file} has a drawing, and ${drawing} is missing`)
        }
        return codeBlock(text)
      },
      table(token) {
        // On a phone every line becomes a block, so the names of the columns go along. The roles keep it a table for a screen reader.
        const names = token.header.map((cell) => plain(this.parser.parseInline(cell.tokens)))
        const head = names.some(Boolean) ? `<thead role="rowgroup"><tr role="row">${names.map((name) => `<th role="columnheader">${escape(name)}</th>`).join('')}</tr></thead>` : ''
        const lines = token.rows.map((row) => {
          const cells = row.map((cell) => this.parser.parseInline(cell.tokens))
          const name = plain(cells[0])
          // Lines with a name of their own can be found and linked to.
          const own = /^<(code|strong)>/.test(cells[0]) && idOf(`row ${name}`)
          if (own) rows.push({ id: own, name, isCode: cells[0].startsWith('<code>'), text: plain(cells.slice(1).join(' ')), heading: headings.at(-1)?.text })
          return `<tr role="row"${own ? ` id="${own}"` : ''}>${cells.map((cell, i) => `<td role="cell"${i && names.length > 2 && names[i] && cell ? ` data-name="${escape(names[i])}"` : ''}>${cell}</td>`).join('')}</tr>`
        })
        return `<div class="wide" tabindex="0" role="region" aria-label="${escape(`${headings.at(-1)?.text ?? page.name}, table ${++tables}`)}"><table role="table">${head}<tbody role="rowgroup">${lines.join('')}</tbody></table></div>\n`
      },
    },
  })
  const html = marked.parse(read(page.file))
  return { ...page, html, headings, links, rows, title: headings.find((h) => h.depth === 1)?.text ?? page.name }
}
const codeBlock = (text) => `<div class="code"><pre tabindex="0"><code>${escape(text)}</code></pre><button type="button" class="copy" hidden>Copy</button></div>\n`

/** For the search: one entry for each heading with the text below it, and one for each line of a table that has a name. */
function searchEntries({ slug, title, html, name: inMenuName, headings, rows, belongsTo }) {
  const { part } = inMenu.find((page) => page.slug === (belongsTo ?? slug))
  const where = `${part}, ${belongsTo ? title : inMenuName}`
  const parts = html.split(/(?=<h[1-4] id=")/).filter((text) => /^<h[1-4] id="/.test(text))
  return [
    ...parts.map((text, i) => {
      const { id, text: name, depth } = headings[i]
      const words = plain(text.replace(/^<h[1-4][^]*?<\/h[1-4]>/, '').replace(/<tr role="row" id=[^]*?<\/tr>|<button[^]*?<\/button>|<svg[^]*?<\/svg>/g, '').replace(/<\/(p|li|td|th|tr|div|pre)>/g, ' ')).replace(/\s+/g, ' ').trim()
      return { to: depth === 1 ? `${slug}.html` : `${slug}.html#${id}`, where, name: name.replace(/^\d+\. /, ''), text: words, ...(depth === 1 ? { page: 1, also: inMenuName } : {}) }
    }),
    ...rows.map(({ id, name, isCode, text, heading }) => ({ to: `${slug}.html#${id}`, where: heading && heading !== title ? `${where}, ${heading}` : where, name, text, line: 1, ...(isCode ? { code: 1 } : {}) })),
  ]
}

const COIN = '<svg viewBox="0 0 32 32" aria-hidden="true"><path class="coin-green" d="M14.5 4a12 12 0 0 0 0 24z"/><path class="coin-ochre" d="M17.5 7a10.5 10.5 0 0 1 0 21z"/></svg>'
const link = (slug, name, current) => `<li><a href="${slug}.html"${slug === current ? ' aria-current="page"' : ''}>${escape(name)}</a></li>`
const groupsOf = (part, current, tag) => part.groups.map((group) => `${group.title ? `<${tag}>${group.title}</${tag}>` : ''}<ul>${group.pages.map(([slug, , name]) => link(slug, name, current)).join('')}</ul>`).join('')
const partOf = (slug) => PARTS.find((part) => part.groups.some((group) => group.pages.some(([name]) => name === slug)))
const questions = (i) => `<ul>${QUESTIONS[i].map(([text, to]) => `<li><a href="${to}">${escape(text)}</a></li>`).join('')}</ul>`

function shell({ title, description, current, main, side = '', toc = '', kind }) {
  const here = partOf(current)
  return `<!doctype html>
<html lang="en" data-theme="light">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'">
<meta name="referrer" content="no-referrer">
<title>${escape(title)}</title>
<meta name="description" content="${escape(description)}">
<meta property="og:title" content="${escape(title)}">
<meta property="og:description" content="${escape(description)}">
<meta property="og:image" content="https://lucio-orlando.github.io/rappenspalter/img/link-preview.png">
<link rel="icon" href="coin.svg" type="image/svg+xml">
<link rel="preload" href="font.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="style.css">
<script src="theme.js"></script>
<script src="page.js" defer></script>
</head>
<body class="${kind}">
<a class="skip" href="#main">Skip to content</a>
<header class="bar">
<a class="name" href="index.html"${current === 'index' ? ' aria-current="page"' : ''}>${COIN}<span>${NAME}</span></a>
<nav class="parts" aria-label="Parts">${PARTS.map((part) => `<a href="${part.groups[0].pages[0][0]}.html"${part === here ? ' aria-current="true"' : ''}>${part.title}</a>`).join('')}</nav>
<button type="button" class="find" hidden>Search <kbd>/</kbd></button>
<button type="button" class="theme" hidden></button>
<button type="button" class="menu-button" aria-expanded="false" aria-controls="menu" hidden>Menu</button>
</header>
<nav id="menu" aria-label="Menu" hidden>${PARTS.map((part) => `<section><h2>${part.title}</h2>${groupsOf(part, current, 'h3')}</section>`).join('')}<button type="button" class="theme"></button></nav>
<div class="page">
${side}
<main id="main" tabindex="-1">
${main}
</main>
${toc}
</div>
<footer class="all">
<nav aria-label="All pages">${PARTS.map((part) => `<section><h2>${part.title}</h2><ul>${part.groups.flatMap((group) => group.pages).map(([slug, , name]) => link(slug, name)).join('')}</ul></section>`).join('')}</nav>
<p><a href="${REPOSITORY}">Code on GitHub</a></p>
</footer>
<dialog class="finder" aria-label="Search">
<div class="finder-top"><label for="search">What are you looking for?</label><button type="button" class="close">Close</button></div>
<input id="search" type="search" autocomplete="off" spellcheck="false" placeholder="backup, RAPPEN_PORT, forgot password">
<p id="count" role="status"></p>
<div id="found"></div>
<div id="often"><h2>Often looked for</h2>${QUESTIONS.map((_, i) => questions(i)).join('')}</div>
</dialog>
</body>
</html>
`
}

function docPage(page) {
  const inMenuAs = page.belongsTo ?? page.slug, { part } = inMenu.find(({ slug }) => slug === inMenuAs)
  const siblings = inMenu.filter((other) => other.part === part), at = siblings.findIndex(({ slug }) => slug === inMenuAs)
  const [before, after] = page.belongsTo ? [siblings[at]] : [siblings[at - 1], siblings[at + 1]]
  const step = (other, text) => (other ? `<a href="${other.slug}.html"><span>${text}</span> ${escape(other.name)}</a>` : '<span></span>')
  const depth = page.headings.filter((h) => h.depth === 2).length > 4 ? 2 : 3
  const parts = page.headings.filter((h) => h.depth > 1 && h.depth <= depth)
  const list = `<ul>${parts.map(({ id, text, depth: d }) => `<li class="depth-${d}"><a href="#${id}">${escape(text)}</a></li>`).join('')}</ul>`
  const hasToc = parts.length > 2
  const filter = LISTS[page.slug] && `<div class="filter" hidden><label for="filter">Find ${LISTS[page.slug]} on this page</label><input id="filter" type="search" autocomplete="off" spellcheck="false"><p role="status"></p></div>`
  const extra = `${hasToc ? `<details class="toc-small"><summary>On this page</summary>${list}</details>` : ''}${filter ?? ''}`
  const first = plain(/<p>([^]*?)<\/p>/.exec(page.html)?.[1] ?? '')
  return shell({
    title: `${page.title}, ${NAME}`, description: first.slice(0, 200), current: inMenuAs, kind: 'doc',
    side: `<nav class="side" aria-label="${part}">${groupsOf(partOf(inMenuAs), inMenuAs, 'h2')}</nav>`,
    main: `<article>${page.html.replace('</p>', () => `</p>${extra}`)}</article>
<div class="end"><nav class="steps" aria-label="Next pages">${step(before, page.belongsTo ? 'Back to' : 'Before')}${step(after, 'Next')}</nav>
<p><a href="${REPOSITORY}/blob/main/${page.file}">This text on GitHub</a></p></div>`,
    toc: hasToc ? `<nav class="toc" aria-label="On this page"><h2>On this page</h2>${list}</nav>` : '',
  })
}

/** Reads everything, and says what is wrong with it. Writes nothing. */
export function readSite() {
  const problems = [], pictures = new Set()
  const read_ = pages.map((page) => render(page, problems, pictures))
  const ids = new Map(read_.map((page) => [page.slug, new Set(page.headings.map((h) => h.id))]))
  const check = (from, slug, hash) => {
    if (!ids.has(slug)) problems.push(`${from} links to ${slug}.html, which does not exist`)
    else if (hash && !ids.get(slug).has(hash)) problems.push(`${from} links to #${hash}, which is not on ${pages.find((p) => p.slug === slug).file}`)
  }
  for (const page of read_) for (const [other, hash] of page.links) check(page.file, other.slug, hash)
  const home = read('site/home.html').replace(/\{\{questions (\d)\}\}/g, (_, i) => questions(Number(i)))
  for (const [, slug, hash] of home.matchAll(/href="([a-z0-9-]+)\.html(?:#([^"]+))?"/g)) check('site/home.html', slug, hash)
  for (const [, file] of home.matchAll(/src="img\/([^"]+)"/g)) pictures.add(`docs/screens/${file}`)
  for (const file of pictures) if (!existsSync(path.join(root, file))) problems.push(`The picture ${file} does not exist`)
  return { pages: read_, home, pictures, problems }
}

export function build(out = path.join(here, 'dist')) {
  const { pages: all, home, pictures, problems } = readSite()
  if (problems.length) throw new Error(problems.join('\n'))
  rmSync(out, { recursive: true, force: true })
  mkdirSync(path.join(out, 'img'), { recursive: true })
  const write = (file, text) => writeFileSync(path.join(out, file), text)
  for (const page of all) write(`${page.slug}.html`, docPage(page))
  const description = 'A budget app for two people, on your own computer or server. No bank login, no cloud, and what is private stays private.'
  write('index.html', shell({ title: `${NAME}, a budget app for two`, description, current: 'index', kind: 'home', main: home.replace(/<pre>([^]*?)<\/pre>/g, (_, text) => codeBlock(plain(text))) }))
  write('404.html', shell({ title: `Not here, ${NAME}`, description, current: '', kind: 'doc', main: '<article><h1>This page is not here</h1><p>It may have another name now. The menu and the search know all of them.</p><p><a href="index.html">To the start</a></p></article>' }))
  write('search.json', JSON.stringify(all.flatMap(searchEntries)))
  // The colours are those of the app, taken from where the app has them.
  const tokens = read('apps/web/src/tokens.css')
  write('style.css', tokens.slice(tokens.indexOf(':root {'), tokens.indexOf('@layer base')) + read('site/style.css'))
  write('page.js', read('site/page.js'))
  cpSync(path.join(root, 'apps/web/public/theme.js'), path.join(out, 'theme.js'))
  cpSync(path.join(root, 'apps/web/public/coin.svg'), path.join(out, 'coin.svg'))
  cpSync(path.join(root, 'apps/web/node_modules/@fontsource-variable/familjen-grotesk/files/familjen-grotesk-latin-wght-normal.woff2'), path.join(out, 'font.woff2'))
  for (const file of [...pictures, 'docs/screens/link-preview.png']) cpSync(path.join(root, file), path.join(out, 'img', path.basename(file)))
  return out
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' }
/** For looking at it here. On GitHub the files are enough. */
export function serve(folder, port = PORT) {
  const server = http.createServer((request, response) => {
    const name = path.basename(new URL(request.url, 'http://here').pathname) || 'index.html'
    const file = [path.join(folder, name), path.join(folder, 'img', name)].find((f) => existsSync(f) && statSync(f).isFile())
    response.writeHead(file ? 200 : 404, { 'Content-Type': TYPES[path.extname(file ?? '.html')] })
    createReadStream(file ?? path.join(folder, '404.html')).pipe(response)
  })
  return new Promise((ready, failed) => server.once('error', failed).listen(port, '127.0.0.1', () => ready(server)))
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    const out = build()
    if (process.argv.includes('--serve')) {
      await serve(out)
      console.log(`\n  Open   http://127.0.0.1:${PORT}\n  Stop   Ctrl+C. After a change, start it again.\n`)
    } else console.log(`  ${out}`)
  } catch (error) {
    console.error(`\n  ${error.message}\n`)
    process.exitCode = 1
  }
}
