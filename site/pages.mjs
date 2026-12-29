// What the documentation consists of, by what somebody wants to do. Each page: address, file, name in the menu.
export const PARTS = [
  { title: 'Use it', groups: [{ pages: [
    ['using', 'docs/using.md', 'Start at home'],
    ['tour', 'docs/tour.md', 'What it does'],
    ['help', 'docs/help.md', 'Help'],
    ['changelog', 'CHANGELOG.md', 'What is new'],
  ] }] },
  { title: 'Run a server', groups: [{ pages: [
    ['server', 'docs/server.md', 'Set up a server'],
    ['server-care', 'docs/server-care.md', 'Looking after it'],
    ['break-in', 'docs/break-in.md', 'After a break-in'],
    ['demo', 'docs/demo.md', 'A public demo'],
  ] }] },
  { title: 'Develop', groups: [
    { title: 'Work on it', pages: [
      ['start', 'docs/dev/start.md', 'Getting started'],
      ['recipes', 'docs/dev/recipes.md', 'Add something'],
      ['testing', 'docs/dev/testing.md', 'Tests'],
      ['contributing', 'CONTRIBUTING.md', 'Contributing'],
    ] },
    { title: 'Look something up', pages: [
      ['configuration', 'docs/dev/configuration.md', 'Settings'],
      ['commands', 'docs/dev/commands.md', 'Commands'],
      ['api', 'docs/dev/api.md', 'Api'],
      ['database', 'docs/dev/database.md', 'Database'],
    ] },
    { title: 'Understand it', pages: [
      ['structure', 'docs/dev/structure.md', 'Where is what'],
      ['architecture', 'docs/architecture.md', 'Architecture'],
      ['decisions', 'docs/decisions/README.md', 'Decisions'],
      ['threat-model', 'docs/threat-model.md', 'Threat model'],
      ['second-wall', 'docs/plan-second-wall.md', 'Planned: a second wall'],
    ] },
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
/** Long lists in which somebody looks for one line. These pages get a field to filter them. */
export const LISTS = { configuration: 'a setting', commands: 'a command', api: 'a route or an error', database: 'a table' }
/** What people come for most, in the order of the parts. On the start page, and in the search before anything is typed. */
export const QUESTIONS = [
  [['I forgot my password', 'help.html#i-forgot-my-password'], ['Make a backup', 'help.html#how-do-i-make-a-backup'], ['Get a new version', 'help.html#how-do-i-get-a-new-version'], ['Move to another computer', 'help.html#how-do-i-move-to-another-computer-or-a-server'], ['What does my partner see?', 'tour.html#what-your-partner-sees']],
  [['Set up a server', 'server.html'], ['Put a backup back', 'server-care.html#put-a-backup-back'], ['Use it behind nginx or Traefik', 'server.html#behind-another-proxy'], ['Update every month', 'server-care.html#a-new-version'], ['Somebody broke in', 'break-in.html']],
  [['Make a first change', 'start.html'], ['Find a setting', 'configuration.html'], ['Find a route', 'api.html'], ['Add a shop or a bank', 'recipes.html'], ['How privacy works', 'architecture.html#1-sharing-totals-without-giving-away-what-is-hidden']],
]
