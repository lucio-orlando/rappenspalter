// Do the developer pages still say what the code does? Settings, commands, routes, tables, errors and numbers, in both
// directions, and every link. Run by pnpm check.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { root } from './lib.mjs'

const read = (file) => (existsSync(path.join(root, file)) ? readFileSync(path.join(root, file), 'utf8') : '')
const under = (folder, ending) =>
  readdirSync(path.join(root, folder), { recursive: true })
    .map((file) => path.join(folder, file))
    .filter((file) => ending.test(file) && !/node_modules|generated|dist\//.test(file))
const all = (text, pattern) => new Set([...text.matchAll(pattern)].map((m) => m[1]))
/** What stands in the first column of the tables, as `code`. */
const firstColumn = (text) => new Set([...text.matchAll(/^\| (`[^|]+) \|/gm)].flatMap(([, cell]) => [...cell.matchAll(/`([^`]+)`/g)].map((m) => m[1])))

const problems = []
/** Both have to know the same names. */
function same(what, page, inCode, inDocs) {
  if (inCode.size === 0) problems.push(`${what}: nothing found in the code, so this check looks in the wrong place`)
  for (const name of inCode) if (!inDocs.has(name)) problems.push(`${page} does not mention ${what} ${name}`)
  for (const name of inDocs) if (!inCode.has(name)) problems.push(`${page} explains ${what} ${name}, which does not exist`)
}

// Settings
const configuration = read('docs/dev/configuration.md')
const code = [...under('apps/api/src', /\.ts$/), ...under('scripts', /\.mjs$/), 'apps/api/test/global-setup.ts', 'apps/web/vite.config.ts', 'apps/web/playwright.config.ts', 'apps/api/vitest.config.ts', 'apps/api/prisma.config.ts']
  .filter((file) => !file.endsWith('check-docs.mjs')).map(read).join('\n')
const compose = ['compose.yaml', 'server/local/demo.yaml', ...under('server', /compose.*\.yaml$/)].map(read).join('\n')
const template = [read('server/rappen'), read('server/demo/run')].map((text) => /<<SETTINGS\n([^]*?)\nSETTINGS/.exec(text)[1]).join('\n')
const settings = new Set([
  ...all(code, /process\.env(?:\.|\[')([A-Z][A-Z_]+)/g),
  ...all(code, /\bread\('([A-Z_]+)'\)/g),
  ...all(compose, /\$\{([A-Z][A-Z0-9_]+)/g),
  ...all(template, /^([A-Z_]+)=/gm),
])
// Of the system, or handed from one script to the next.
for (const name of ['PATH', 'IMAGES_VERSION', 'RAPPEN_FRESH_WEB_PORT', 'RAPPEN_SERVER_PORT']) settings.delete(name)
same('the setting', 'docs/dev/configuration.md', settings, new Set([...firstColumn(configuration)].filter((name) => /^[A-Z][A-Z0-9_]+$/.test(name))))

// Numbers: | what | value | `NAME` in `file` |
let numbers = 0
for (const [, value, name, file] of configuration.matchAll(/^\| [^|]+ \| ([^|]+) \| `(\w+)` in `([^`]+)` \|$/gm)) {
  numbers++
  const found = new RegExp(`\\b${name}(?:: \\w+)? = ([\\d_.* ]+)`).exec(read(file))?.[1]
  const inCode = found?.split('*').map((n) => Number(n.replaceAll('_', ''))).reduce((a, b) => a * b, 1)
  const written = Number(/\d[\d,.]*/.exec(value)?.[0].replaceAll(',', ''))
  const unit = value.includes('MB') ? 1024 * 1024 : value.includes('CHF') ? 100 : value.includes('%') ? 0.01 : 1
  if (inCode === undefined || Math.abs(inCode - written * unit) > 1e-9) problems.push(`docs/dev/configuration.md says ${value} for ${name}, and ${file} says ${found ?? 'nothing'}`)
}
if (numbers < 20) problems.push('docs/dev/configuration.md: the table of fixed numbers is gone, or written differently')

// Commands
const commands = read('docs/dev/commands.md')
const inFirst = [...firstColumn(commands)]
const words = (start) => new Set(inFirst.filter((c) => c.startsWith(start)).map((c) => c.slice(start.length).split(' ')[0]))
same('the command pnpm', 'docs/dev/commands.md', new Set(Object.keys(JSON.parse(read('package.json')).scripts)), words('pnpm '))
const branches = (text) => new Set([...text.slice(text.lastIndexOf('\ncase ')).matchAll(/^ {2}([a-z][a-z |-]*)\)/gm)].flatMap(([, names]) => names.split(' | ')))
same('the command ./server/rappen', 'docs/dev/commands.md', branches(read('server/rappen')), words('./server/rappen '))
same('the command ./server/demo/run', 'docs/dev/commands.md', branches(read('server/demo/run')), words('./server/demo/run '))

// Routes and errors
const apiPage = read('docs/dev/api.md')
const routes = new Set()
for (const file of under('apps/api/src', /\.controller\.ts$/)) {
  const text = read(file)
  const base = /@Controller\((?:'([^']*)')?\)/.exec(text)[1]
  for (const [, method, rest] of text.matchAll(/^ {2}@(Get|Post|Put|Patch|Delete)\((?:'([^']*)')?\)/gm)) routes.add(`${method.toUpperCase()} /${[base, rest].filter(Boolean).join('/')}`)
}
const described = [...firstColumn(apiPage)]
same('the route', 'docs/dev/api.md', routes, new Set(described.filter((name) => /^[A-Z]+ \//.test(name))))
same('the error', 'docs/dev/api.md', all(/ErrorCode, HttpStatus> = \{([^]*?)\n\}/.exec(read('apps/api/src/common/errors.ts'))[1], /^ {2}'?([a-z-]+)'?:/gm), new Set(described.filter((name) => /^[a-z-]+$/.test(name))))

// Tables of the database
same('the table', 'docs/dev/database.md', all(read('apps/api/prisma/schema.prisma'), /^model (\w+)/gm), new Set([...firstColumn(read('docs/dev/database.md'))].filter((name) => /^[A-Z]\w+$/.test(name))))

// Every link, by building the site without writing it.
if (existsSync(path.join(root, 'site/build.mjs'))) {
  const { readSite } = await import('../site/build.mjs')
  problems.push(...readSite().problems)
} else problems.push('site/build.mjs is missing')

if (problems.length) {
  console.error(`\n  The docs and the code do not agree:\n  - ${problems.join('\n  - ')}\n`)
  process.exit(1)
}
console.log(`  The docs agree with the code: ${settings.size} settings, ${numbers} numbers, ${routes.size} routes, and every link.`)
