// What the documentation consists of, in the order of the menu: address, file, name in the menu.
export const SECTIONS = [
  { title: 'Use it', pages: [
    ['using', 'docs/using.md', 'On your computer'],
    ['server', 'docs/server.md', 'On your own server'],
    ['demo', 'docs/demo.md', 'A demo for everybody'],
    ['changelog', 'CHANGELOG.md', 'What has changed'],
  ] },
  { title: 'Work on it', pages: [
    ['start', 'docs/dev/start.md', 'Getting started'],
    ['configuration', 'docs/dev/configuration.md', 'Configuration'],
    ['commands', 'docs/dev/commands.md', 'Commands'],
    ['structure', 'docs/dev/structure.md', 'Code layout'],
    ['api', 'docs/dev/api.md', 'The api'],
    ['database', 'docs/dev/database.md', 'The database'],
    ['testing', 'docs/dev/testing.md', 'Tests and checks'],
    ['recipes', 'docs/dev/recipes.md', 'Adding something'],
    ['contributing', 'CONTRIBUTING.md', 'Contributing'],
  ] },
  { title: 'Why it is so', pages: [
    ['architecture', 'docs/architecture.md', 'Architecture'],
    ['decisions', 'docs/decisions/README.md', 'Decisions'],
    ['threat-model', 'docs/threat-model.md', 'Threat model'],
    ['audit', 'docs/audit.md', 'Security review'],
    ['second-wall', 'docs/plan-second-wall.md', 'A second wall'],
    ['log', 'docs/decisions/log.md', 'Decision log'],
  ] },
]
/** Reached from another page, and not in the menu: address, file, name, and which page of the menu they belong to. */
export const INSIDE = [
  ['security', 'SECURITY.md', 'Report a hole', 'threat-model'],
  ...[
    '01-files-instead-of-a-bank-connection', '02-one-gate-for-reading', '03-the-preview-is-the-import', '04-a-frozen-key-for-bookings', '05-one-change-at-a-time',
    '06-sessions-in-the-database', '07-slow-down-instead-of-locking-out', '08-the-server-cannot-open-its-backups', '09-the-core-knows-no-clock', '10-a-household-for-every-visitor',
  ].map((name) => [`decision-${name}`, `docs/decisions/${name}.md`, `Decision ${Number(name.slice(0, 2))}`, 'decisions']),
]
