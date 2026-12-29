// The documentation as a website: node site/build.mjs [--serve]. The texts stay in docs/, readable on GitHub as they are.
// Everything is by hand but the reading of Markdown, which has too many corners for that.
import { createReadStream, cpSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { Marked } from 'marked'
import { INSIDE, SECTIONS } from './pages.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(here, '..')
const REPOSITORY = 'https://github.com/lucio-orlando/rappenspalter'
const NAME = 'Rappenspalter'
export const PORT = 4740

const read = (file) => readFileSync(path.join(root, file), 'utf8')
const escape = (text) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
const plain = (html) => html.replace(/<[^>]+>/g, '').replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&quot;', '"').replaceAll('&#39;', "'").replaceAll('&amp;', '&')
/** The same names as on GitHub, so that a link works in both places. */
const slugOf = (text) => text.toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').trim().replace(/\s/g, '-')

const inMenu = SECTIONS.flatMap((section) => section.pages.map(([slug, file, name]) => ({ slug, file, name, section: section.title })))
const pages = [...inMenu, ...INSIDE.map(([slug, file, name, belongsTo]) => ({ slug, file, name, belongsTo }))]
const bySource = new Map(pages.map((page) => [page.file, page]))

/** Reads one page. Links to other pages become links on the site, links to code lead to GitHub. */
function render(page, problems, pictures) {
  const headings = [], links = [], used = new Map()
  let tables = 0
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
        const inner = this.parser.parseInline(tokens), text = plain(inner)
        const base = slugOf(text), before = used.get(base) ?? 0
        used.set(base, before + 1)
        const id = before ? `${base}-${before}` : base
        headings.push({ id, text, depth })
        return depth === 1 ? `<h1 id="${id}">${inner}</h1>\n` : `<h${depth} id="${id}"><a class="anchor" href="#${id}">${inner}</a></h${depth}>\n`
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
        const cells = (row, tag) => `<tr>${row.map((cell) => (cell.text ? `<${tag}>${this.parser.parseInline(cell.tokens)}</${tag}>` : '<td></td>')).join('')}</tr>`
        const head = token.header.some((cell) => cell.text) ? `<thead>${cells(token.header, 'th')}</thead>` : ''
        return `<div class="wide" tabindex="0" role="region" aria-label="${escape(`${headings.at(-1)?.text ?? page.name}, table ${++tables}`)}"><table>${head}<tbody>${token.rows.map((row) => cells(row, 'td')).join('')}</tbody></table></div>\n`
      },
    },
  })
  const html = marked.parse(read(page.file))
  return { ...page, html, headings, links, title: headings.find((h) => h.depth === 1)?.text ?? page.name }
}
const codeBlock = (text) => `<div class="code"><pre tabindex="0"><code>${escape(text)}</code></pre><button type="button" class="copy" hidden>Copy</button></div>\n`

/** For the search: one entry for each heading, with the text below it. */
function searchEntries({ slug, title, html }) {
  return html.split(/(?=<h[1-3] id=")/).flatMap((part) => {
    const [, id, heading] = /^<h[1-3] id="([^"]+)">([^]*?)<\/h[1-3]>/.exec(part) ?? []
    if (!id) return []
    const text = plain(part.replace(/^<h[1-3][^]*?<\/h[1-3]>/, '').replace(/<button[^]*?<\/button>/g, '').replace(/<svg[^]*?<\/svg>/g, '').replace(/<\/(p|li|td|th|tr|div)>/g, ' ')).replace(/\s+/g, ' ').trim()
    const name = plain(heading)
    return [{ to: name === title ? `${slug}.html` : `${slug}.html#${id}`, page: title, name, text }]
  })
}

const COIN = '<svg viewBox="0 0 32 32" aria-hidden="true"><path class="coin-green" d="M14.5 4a12 12 0 0 0 0 24z"/><path class="coin-ochre" d="M17.5 7a10.5 10.5 0 0 1 0 21z"/></svg>'
const link = ({ slug, name }, current) => `<li><a href="${slug}.html"${slug === current ? ' aria-current="page"' : ''}>${escape(name)}</a></li>`
const menu = (current) => SECTIONS.map(({ title }) => `<h2>${title}</h2><ul>${inMenu.filter((page) => page.section === title).map((page) => link(page, current)).join('')}</ul>`).join('')

function shell({ title, description, current, main, aside = '', kind }) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'">
<meta name="referrer" content="no-referrer">
<meta name="color-scheme" content="light dark">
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
<header>
<a class="name" href="index.html"${current === 'index' ? ' aria-current="page"' : ''}>${COIN}<span>${NAME}</span></a>
<button type="button" class="menu-button" aria-expanded="false" aria-controls="menu" hidden>Menu</button>
<div id="menu">
<div class="search" hidden><label for="search">Search</label><input id="search" type="search" autocomplete="off" spellcheck="false"><div id="found" aria-live="polite"></div></div>
<nav aria-label="Pages">${menu(current)}</nav>
<div class="outside"><a href="${REPOSITORY}">GitHub</a><button type="button" class="theme" hidden></button></div>
</div>
</header>
<main id="main" tabindex="-1">
${main}
</main>
${aside}
</body>
</html>
`
}

function docPage(page) {
  const at = inMenu.findIndex(({ slug }) => slug === (page.belongsTo ?? page.slug))
  const [before, after] = page.belongsTo ? [inMenu[at]] : [inMenu[at - 1], inMenu[at + 1]]
  const step = (other, text) => (other ? `<a href="${other.slug}.html"><span>${text}</span> ${escape(other.name)}</a>` : '<span></span>')
  const parts = page.headings.filter((h) => h.depth === 2)
  const first = plain(/<p>([^]*?)<\/p>/.exec(page.html)?.[1] ?? '')
  return shell({
    title: `${page.title}, ${NAME}`, description: first.slice(0, 200), current: page.belongsTo ?? page.slug, kind: 'doc',
    main: `<article>${page.html}</article>
<footer><nav class="steps" aria-label="Next pages">${step(before, page.belongsTo ? 'Back to' : 'Before')}${step(after, 'Next')}</nav>
<p><a href="${REPOSITORY}/blob/main/${page.file}">This text on GitHub</a></p></footer>`,
    aside: parts.length > 1 ? `<aside><nav aria-label="On this page"><h2>On this page</h2><ul>${parts.map(({ id, text }) => `<li><a href="#${id}">${escape(text)}</a></li>`).join('')}</ul></nav></aside>` : '',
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
  const home = read('site/home.html')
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
