import type { ChangeReason, ErrorCode, ImportFileDto, Interval, NextAction, Suggestion, Visibility } from '@rappen/core'
import { abs, bare, chf, chfExact, count as counted, dates, firstOf, listWith } from './format.ts'

/**
 * Every word people read, in English. The other languages have the same shape, so a text that is missing there does not compile.
 * Money and dates come in as data and are put into words here too.
 */
export const calendar = dates({
  months: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
  short: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
})
const { monthName, monthYear, periodName, day, dayYear } = calendar
const count = (n: number, one: string, many = `${one}s`) => counted(n, one, many)
const list = listWith('and')

const PER: Record<Interval, string> = { monthly: 'a month', quarterly: 'a quarter', 'half-yearly': 'a half-year', yearly: 'a year' }
const BILL: Record<Interval, string> = { monthly: 'monthly', quarterly: 'quarterly', 'half-yearly': 'half-yearly', yearly: 'yearly' }

export const t = {
  app: 'Rappenspalter',
  promise: 'Ten minutes a month, and you know what to change.',
  language: { title: 'Language', note: (partner: string) => `Only for you. ${partner} has their own.` },
  nav: { month: 'Month', review: 'Review', savings: 'Savings', bills: 'Bills', spending: 'Spending', ahead: 'Ahead', import: 'Import', safety: 'Security', household: 'Household', logout: 'Log out', main: 'Main', skip: 'Skip to content' },
  common: {
    importFile: 'Import a file',
    cancel: 'Cancel', close: 'Close', save: 'Save', undo: 'Undo', retry: 'Try again', back: 'Back', remove: 'Remove', delete: 'Delete', loading: 'One moment',
    around: (date: string) => `around ${date}`,
  },

  errors: {
    'login-failed': 'That email and password do not match. Check both and try again.',
    'too-many-attempts': 'Too many tries. Wait a minute, then try again.',
    'signed-out': 'You are signed out. Log in to go on.',
    'not-found': 'This is no longer here. Go back and pick something else.',
    invalid: 'That did not fit. Check what you entered and try again.',
    'file-too-large': 'That is too much at once: 10 MB for one file, 40 MB together. Take fewer files, or a shorter period.',
    'splits-do-not-balance': 'The parts do not add up to the whole amount.',
    'transfer-is-shared': 'Transfers are already left out of all totals, so there is nothing to hide.',
    'import-not-ready': 'One file still needs an answer. Nothing was imported.',
    'already-running': 'You are already trying something in this category. Let that finish first.',
    'baseline-too-short': 'There is no baseline yet. Import at least three complete months first.',
    'not-ready': 'This step is not open yet. Reload to see where you both are.',
    'setup-code-wrong': 'That is not the setup code. It stands in the settings of the server, as SETUP_CODE.',
    'phone-code-wrong': 'This code does not fit. The app shows a new one every half minute, and a recovery code works only once.',
    'code-wrong': 'This code is not valid any more, or has a typing mistake. Check it, or ask for a new one.',
    'proof-needed': 'First show that it is you.',
    'password-wrong': 'That is not your current password.',
    'password-weak': 'This password is too easy to guess. Take several words that do not belong together.',
    'password-outdated': 'This password is too easy to guess for the internet. Set a new one with “Forgot your password?”.',
    'link-wrong': 'This link is not valid any more. It works once, for 30 minutes. Ask for a new one.',
    'name-taken': 'There is already a category with this name here.',
    'email-taken': 'This email is already used here. Take another one.',
    'balance-changed': 'What is between you has changed. Nothing was noted. Check the new amount.',
    'too-late-to-undo': 'It is too late to undo this: something else was entered since.',
    unexpected: 'Something broke on our side. Nothing was changed. Try again.',
    offline: 'The app cannot reach its server. Check that it is running, then try again.',
  } satisfies Record<ErrorCode | 'offline', string>,
  errorTitle: 'This did not load',
  crashed: { title: 'This page stumbled', body: 'Your data is fine. Reload to carry on.', action: 'Reload' },
  notFound: { title: 'Nothing here', body: 'This address does not lead anywhere.', action: 'Go to your month' },

  login: {
    title: 'Good to see you.',
    email: 'Email', password: 'Password', submit: 'Log in',
    demo: 'Have a look around', demoBody: 'Lea and Marco are invented, and so is their money.',
    openDemo: 'This copy is yours alone, and it is deleted after a day. Please do not import files of your own.',
    as: (name: string) => `Continue as ${name}`, or: 'Or with your password',
    forgot: 'Forgot your password?',
    stay: 'Stay logged in for 14 days', stayHint: 'Only if nobody else uses this computer.',
    ended: 'You were logged out after 15 minutes without activity.',
    stillThere: 'Are you still there?', stillThereBody: 'In less than a minute you will be logged out, so that nobody else sees your money.', here: 'I am here',
  },

  secondStep: {
    title: 'Your phone as a second key', why: 'This app is on the internet. So besides your password it asks for a code that only your phone knows.',
    needsApp: 'You need an authenticator app on your phone, for example Google Authenticator, 2FAS, or Passwords on an iPhone.', haveApp: 'I have one',
    scan: 'Scan this with the app:', picture: 'Picture for the authenticator app', openHere: 'Open it on this phone', orType: 'Or type this key into the app:',
    code: 'Code from the app', codeHint: 'Six digits. The app shows new ones every half minute.', confirm: 'Check the code',
    enterTitle: 'And now the code', enterBody: 'Open the authenticator app on your phone. It shows six digits for Rappenspalter.',
    useRecovery: 'I do not have my phone', useApp: 'Use the app after all', recoveryCode: 'Recovery code', recoveryBody: 'Take one of the recovery codes you kept. Each one works once.',
    codesTitle: 'For the day your phone is gone', codesBody: 'With one of these codes you still get in. Each works once. They are shown only now, so keep them where you keep important papers, not on your phone.',
    copy: 'Copy', copied: 'Copied', save: 'Save as a file', kept: 'I have put them in a safe place', done: 'Done',
  },

  reset: {
    forgotTitle: 'Forgot your password?', forgotBody: 'We send you a link to choose a new one.', send: 'Send the link',
    sentTitle: 'Look into your mailbox', sentBody: 'If this email has a login here, a link is on its way. It works for 30 minutes. Nothing there? Look into the spam folder.',
    tooMany: 'Too many requests for now. Look into your mailbox, also in the spam folder: a link may be there already. Otherwise try again in an hour.',
    noMail: 'This app cannot send mail. Whoever runs it can make a link for a new password. The README says how.',
    title: 'Choose a new password', body: 'Afterwards you are logged out everywhere.', another: 'Send me a new link',
    doneTitle: 'Your new password counts', doneBody: 'Log in with it now.',
  },

  safety: {
    title: 'Login and security', lead: 'Your password, your phone as a second key, and where you are logged in.',
    login: 'How you log in', codes: 'Recovery codes',
    secondStep: 'Your phone as a second key', on: 'It is on: a login needs your password and a code from your phone.',
    offer: 'Would you like your phone as a second key? Then nobody gets in with your password alone, and it takes one minute to set up.',
    codesLeft: (n: number) => (n === 1 ? 'One recovery code is left.' : `${n} recovery codes are left.`),
    setUp: 'Set it up', newPhone: 'Use another phone', newCodes: 'Make new recovery codes', turnOff: 'Turn it off', offBody: 'After this, your password alone is enough to get in.',
    prove: 'First show that it is you.', oldCodes: 'The server has a new secret. Please make new recovery codes: the old ones will stop working.', codeOrRecovery: 'Code from the app, or a recovery code',
    devices: 'Where you are logged in', here: 'here', since: (at: string, address: string) => `since ${at}, from ${address}`,
    lastUsed: (at: string, from: string) => `last used ${at}, from ${from}`, end: 'Log out', endOne: (device: string) => `Log out ${device}`, ended: 'That login has ended.', devicesNote: '“Log out” in the menu ends all of them at once.',
    backups: 'Backups', lastBackup: (at: string) => `The last good one is from ${at}. One is made every day.`, noBackup: 'There is none yet. The first one is made right after the start.', backupLate: 'There has been no good backup for more than a day. Whoever runs the server should look at it.',
    events: 'What happened', noEvents: 'Nothing yet.', more: (n: number) => `Show ${n} more`, eventsNote: 'Only you see this. It is deleted after 90 days at the latest. Something was not you? Change your password.',
    kinds: { login: 'Logged in', 'wrong-password': 'Wrong password', 'wrong-code': 'Wrong code', 'password-only': 'Right password, but the code was missing', 'password-outdated': 'Right password, but too easy for a server', 'recovery-code': 'Recovery code used', 'password-changed': 'Password changed', 'reset-asked': 'Link for a new password sent', 'password-reset': 'New password set by link', 'second-step-on': 'Phone set up as a second key', 'second-step-off': 'Second key turned off', 'new-codes': 'New recovery codes', invited: 'Code made for the other person', 'invite-withdrawn': 'That code withdrawn', 'partner-joined': 'The other person has joined', 'session-moved': 'A login came from another browser', 'session-ended': 'Another login ended', 'logged-out': 'Logged out everywhere' },
  },

  setup: {
    title: 'Setup', leave: 'Finish later', next: 'Next', later: 'Do this later', goOn: 'Go on without another file', again: 'Go through the setup again',
    steps: { you: 'You', partner: 'Partner', accounts: 'Accounts', settings: 'Settings', import: 'First file', salary: 'Salary', ready: 'Ready' },
    stepOf: (n: number, all: number, name: string) => `Step ${n} of ${all}: ${name}`,
    youTitle: 'Welcome. Who are you?', youBody: 'This takes about five minutes. Everything stays on this computer.', youBodyServer: 'This takes about five minutes. Everything stays on this server.', setupCode: 'Setup code', setupCodeHint: 'It is in the settings of this server, as SETUP_CODE.',
    yourName: 'Your first name', emailHint: 'Only for logging in. Nothing is ever sent to it.', emailHintMail: 'For logging in, and for mails about your login. Never anything about money.',
    passwordHint: (n: number) => `At least ${n} characters.`, showPassword: 'Show the password',
    noReset: 'Keep it in a safe place. If you forget it, only whoever runs this app can help.', passwordIdea: 'Several words that do not belong together are best.',
    partnerTitle: 'Who do you share your money with?', partnerBody: 'A name is enough for now. They choose their own password later, and you never see it.', partnerName: 'Their first name',
    accountsTitle: 'Which accounts do you use?', accountsBody: (partner: string) => `Add the ones you want to import: the account you share, your own, your credit card. ${partner}’s own accounts are for ${partner} to add.`,
    iban: 'IBAN (optional)', ibanHint: 'With it, the app recognises files from this account by itself.', ibanWrong: 'This IBAN is not complete or has a typing mistake.',
    another: 'Add another account', removeOne: (name: string) => `Remove ${name}`, removed: (name: string) => `${name} is removed.`,
    settingsTitle: (partner: string) => `What ${partner} can see`, settingsBody: (partner: string) => `Shared accounts are always open to you both. Rows from your own accounts start as shared too, and you decide for each one what ${partner} sees.`,
    settingsHow: 'To change it, open a row and pick a level. You can do that at any time.',
    importTitle: 'Your first bank file',
    importHow: ['Log in to your e-banking and look for “Export” or “Download” near your bookings.', 'Pick camt.053 if your bank offers it, otherwise CSV.', 'Take the last twelve months if you can. Three are enough to start, and more finds yearly bills too.'],
    salaryTitle: 'What do you earn?', salaryBody: (partner: string) => `With this, the app predicts your next 12 months. You find it under Ahead, and can change it there at any time. ${partner} sees these numbers too, and can add their own salary.`,
    readyTitle: (name: string) => `Ready, ${name}.`, readyBody: 'From now on it takes ten minutes, once a month.', finish: 'Go to your month',
    routine: [['Import', 'Each of you loads the newest files from the bank. Rows that are already here are never added twice.'], ['Review', 'Sort the few shops the app does not know yet. It remembers them.'], ['Check-in', 'Say what was worth it, look at the answers together, and pick one goal.']],
    inviteTitle: (partner: string) => `Let ${partner} in`, inviteBody: (partner: string) => `${partner} needs a code once, to choose their own password.`,
    openCode: (partner: string, until: string) => `A code for ${partner} is waiting, until ${until}. For your safety it is shown only once.`, withdraw: 'Withdraw it', withdrawn: 'The code does not work any more.', newCode: 'Make a new code',
    makeCode: (partner: string) => `Make a code for ${partner}`, codeHowServer: (partner: string, days: number) => `Give it to ${partner} in person or by phone. On the login page, “I have a code” leads in. It works once, for ${days} days. A newer code replaces it.`,
    codeHow: (partner: string, days: number) => `Write it down for ${partner}. On the login page of this computer, “I have a code” leads in. It works once, for ${days} days. A newer code replaces it.`,
    handOver: (partner: string) => `${partner} is here now`,
    haveCode: 'I have a code', joinTitle: 'Good that you are here.', joinBody: 'Choose your own password. Nobody else gets to know it.', code: 'Code', join: 'Join', toLogin: 'Go to the login',
  },

  year: {
    title: 'Year in review', link: (year: string) => `The whole year ${year}`, go: (year: string) => `Go to ${year}`, keys: 'Left and right arrow keys move between years.',
    kept: 'You kept', keptTail: (year: string, soFar: boolean) => `in ${year}${soFar ? ' so far' : ''}.`,
    short: (_soFar: boolean) => 'You spent', shortTail: (year: string, soFar: boolean) => `more than came in, in ${year}${soFar ? ' so far' : ''}.`,
    counted: (months: number) => (months === 1 ? 'From one finished month.' : `From ${months} finished months.`),
    months: 'Month by month',
    compared: (months: number, before: string) => `Compared with ${before}, over the ${months} months both years have`,
    nothingToCompare: 'There is nothing to compare with yet: it takes three months that both years have.',
    unsorted: (amount: number) => `${chf(amount)} from the compared months is in no category yet, so this can still change.`,
    nothingChanged: (before: string) => `Nothing changed much compared with ${before}.`,
    was: (actual: number, before: string, prior: number) => `${chf(actual)}, in ${before} ${chf(prior)}`,
    worth: 'What was worth it', worthAside: 'Shops you both rated', worthNone: 'No shop has enough answers from both of you in this year’s check-ins.',
    saved: 'What you saved', cameIn: 'Came in', wentOut: 'Spent', stayed: 'Kept', missing: 'Short',
    proven: (amount: number, year: string) => `Experiments that ended in ${year} have proven ${chf(amount)} saved. That much less was spent, it is not extra money on top.`,
    provenNone: (year: string) => `No experiment that ended in ${year} has proven a saving.`,
    tagsAside: 'Shared spending',
    empty: { title: 'No year to look back on yet', body: 'Import a bank file. Once a month in it is over, the year shows here.' },
  },
  overview: {
    kept: 'You kept', short: 'You were short', keptSoFar: 'So far you kept', shortSoFar: 'So far you are short',
    inMonth: (month: string, difference: number | null) => {
      const place = `in ${monthName(month)}`
      if (difference === null) return `${place}.`
      if (Math.abs(difference) < 2000) return `${place}, about the same as usual.`
      return `${place}, ${abs(difference)} ${difference > 0 ? 'more' : 'less'} than usual.`
    },
    soFar: (month: string) => `in ${monthName(month)}. The month is not over yet.`,
    mayHide: 'This may not include hidden spending.',
    previous: (month: string) => `Go to ${monthYear(month)}`, next: (month: string) => `Go to ${monthYear(month)}`,
    keys: 'Left and right arrow keys move between months.',
    chartTitle: 'Money left, month by month',
    square: (amount: number) => `One square is ${chf(amount)}.`,
    usual: (amount: number) => `The dashed line is your usual ${chf(amount)}.`,
    chartText: (months: { month: string; kept: number }[]) => `Money left per month. ${months.map((m) => `${monthYear(m.month)}: ${chf(m.kept)}`).join('. ')}.`,
    spent: 'Where it went', spentTotal: (amount: number) => `${chf(amount)} spent`,
    fixed: 'Fixed', flexible: 'Flexible', unsorted: 'Not sorted yet', private: 'Private',
    goal: 'Your goal this month',
    invested: (invested: number, kept: number) => (invested < 0 ? `${abs(invested)} came out of your investments. That is no income.` : invested <= kept ? `${chf(invested)} of that is invested.` : `${chf(invested)} went into investments. That is no spending.`),
    double: {
      title: 'Was this charged twice?', lead: 'Same shop, same amount, within three days. Two tickets for two people look like this too.',
      row: (amount: number, first: string, second: string) => `${chfExact(amount)} ${first === second ? `twice on ${day(first)}` : `on ${first.slice(0, 7) === second.slice(0, 7) ? Number(first.slice(8)) : day(first)} and ${day(second)}`}`,
      fine: 'Both are right', claim: 'Ask for it back', waiting: (amount: number) => `You are getting ${chfExact(amount)} back. This goes away when the refund is imported.`, settled: 'It is settled',
      saidFine: 'Good. Both charges stay.', saidClaimed: (name: string) => `Noted. Write to ${name}, and this stays here until the refund arrives.`,
    },
    changed: 'What changed', nothingChanged: 'Nothing stands out. A month like the others.',
    tooEarly: 'After three months there is enough to compare with.',
    usualTick: 'Usual amount',
    allRows: 'All rows of this month',
    more: (n: number) => `Show ${n} smaller ones`, fewer: 'Show fewer',
    privateOpen: (mine: number, partner: string) =>
      mine === 0
        ? `When you both finish the check-in, a private total from ${partner} may join this month.`
        : `Your private spending is ${chf(mine)}. ${partner} will see that one number once you both finish the check-in.`,
    privateClosed: (mine: number, partner: number, name: string) =>
      mine === 0 && partner === 0
        ? 'Neither of you had private spending to report.'
        : `Private spending is in the totals: ${list([...(mine ? [`${chf(mine)} from you`] : []), ...(partner ? [`${chf(partner)} from ${name}`] : [])])}.`,
    empty: { title: 'Start with a bank file', body: 'Drop an export from your bank here, and your first month appears.' },
  },
  change: {
    amount: (difference: number) => `${abs(difference)} ${difference > 0 ? 'more' : 'less'}`,
    reason: (r: ChangeReason): string => {
      switch (r.type) {
        case 'new-merchant': return `${r.merchantName} is new this month: ${chf(r.amount)}.`
        case 'merchant-more': return `Mostly ${r.merchantName}, ${chf(r.amount)} above usual.`
        case 'merchant-less': return `Mostly ${r.merchantName}, ${chf(r.amount)} below usual.`
        case 'merchant-gone': return `Nothing from ${r.merchantName} this month.`
        case 'more-often': return r.count > r.usualCount ? `${count(r.count, 'purchase')} instead of the usual ${r.usualCount}.` : 'As many purchases as usual, but larger ones.'
        case 'less-often': return r.count < r.usualCount ? `${count(r.count, 'purchase')} instead of the usual ${r.usualCount}.` : 'As many purchases as usual, but smaller ones.'
        case 'irregular-bill': return `The ${BILL[r.interval]} bill from ${r.merchantName} arrived: ${chf(r.amount)}.`
        case 'refund': return `${r.merchantName} gave back ${chf(r.amount)}.`
      }
    },
  },
  action: {
    text: (a: NextAction, partner: string): string => {
      switch (a.type) {
        case 'import': return `The files for ${monthName(a.month)} are missing.`
        case 'review': return `${count(a.count, 'row')} ${a.count === 1 ? 'needs' : 'need'} a quick look.`
        case 'check-in': return a.partnerDone ? `${partner} has finished rating. Your part takes about ten minutes.` : `${monthName(a.month)} is over. Look back at it together, in about ten minutes.`
        case 'waiting': return `Your part of ${monthName(a.month)} is done. Now it is ${partner}’s turn.`
        case 'contract': return `Decide about ${a.name} by ${day(a.cancelBy)}.`
        case 'suggestion': return a.rise ? `${a.rise.category} was ${chf(a.rise.above)} above usual in ${monthName(a.rise.month)}. There is an idea for it.` : `There is an idea that could save ${chf(a.yearly)} a year.`
        case 'none': return 'Nothing to do. See you next month.'
      }
    },
    button: (a: NextAction): string => {
      switch (a.type) {
        case 'import': return 'Import files'
        case 'review': return 'Review them'
        case 'check-in': return `${a.started ? 'Continue' : 'Start'} the ${monthName(a.month)} check-in`
        case 'waiting': return ''
        case 'contract': return 'Look at contracts'
        case 'suggestion': return 'See the idea'
        case 'none': return ''
      }
    },
  },

  rows: {
    title: 'Rows', titleIn: (category: string, period?: string) => (period ? `${category} in ${periodName(period)}` : category),
    search: 'Search', searchHint: 'Shop or text', month: 'Month or year', category: 'Category', allMonths: 'All months', wholeYear: (year: string) => `All of ${year}`, allCategories: 'All categories',
    summary: (n: number, total: number, isOneThing: boolean) => `${count(n, 'row')}, ${chfExact(total)}${isOneThing ? '' : ' without transfers'}`, page: (from: number, to: number) => `Showing ${from} to ${to}`,
    save: 'Save as CSV', saveHint: 'For a spreadsheet or the tax return. It contains exactly these rows, including the ones only you can see.',
    unsorted: 'Not sorted yet',
    show: 'Show', types: { spending: 'Spending', income: 'Income', all: 'Everything' }, where: 'Where it went',
    filters: 'Filters', moreFilters: 'More filters', fewerFilters: 'Fewer filters', clear: 'Clear all filters', remove: (what: string) => `Remove filter: ${what}`,
    from: 'From day', to: 'To day', min: 'At least', max: 'At most', account: 'Account', allAccounts: 'All accounts', sharedBy: (partner: string) => `Shared by ${partner}`,
    order: 'Order', newest: 'Newest first', largest: 'Largest first',
    anyTag: 'Any tag',
    chips: { tag: (name: string) => `tag ${name}`, from: (d: string) => `from ${d}`, to: (d: string) => `to ${d}`, min: (amount: string) => `at least ${amount}`, max: (amount: string) => `at most ${amount}` },
    type: { transfer: 'Transfer', 'card-bill': 'Card bill, purchases are listed one by one', 'missing-card': 'Card, details missing' } as Record<string, string>,
    split: (n: number) => `Split in ${n}`,
    more: 'Next 100 rows', newer: 'Previous 100 rows',
    empty: { title: 'No rows match', body: 'Try another month, or clear the search.', action: 'Clear all' },
  },
  trends: {
    see: (month: string) => `See ${monthName(month)}`, whatIn: (month: string) => `What was it in ${monthName(month)}?`, calm: (n: number) => `Show ${n} that stayed the same`,
    title: 'Trends', lead: 'How your money has moved, in finished months.', link: 'See all trends', over: 'Over time',
    period: 'Period', months: (n: number) => `${n} months`, missing: 'No file for this month', open: (month: string) => `Open ${monthName(month)}`,
    in: 'Came in', out: 'Went out', kept: 'Left', balance: 'In your accounts',
    flow: 'In and out', flowHint: 'The column is what went out, the line above it what came in. The gap between them is what was left.',
    categories: 'Category by category', categoriesHint: 'The green months are the last three. Below is how they differ from the months before. Each picture has its own scale.',
    order: 'Order', largest: 'Largest first', changed: 'Changed most', all: 'All categories',
    average: (amount: number) => `${chf(amount)} a month`, averageTail: 'a month on average', total: (amount: number, n: number) => `${chf(amount)} in ${count(n, 'month')}`,
    change: (by: number) => `${abs(by)} a month ${by > 0 ? 'more' : 'less'} than before`, same: 'About the same as before', tooEarly: 'Too early to compare',
    monthly: 'Month by month', spent: 'Spent', compare: 'Compare with the year before', yearBefore: 'Year before', usual: (amount: number) => `The dashed line is a usual month: ${chf(amount)}.`,
    shops: 'Where you spent it', purchases: (n: number, each: number) => `${count(n, 'purchase')}${n > 1 ? `, about ${chf(each)} each` : ''}`, allRows: 'All rows',
    table: 'Show as a table', hideTable: 'Hide the table',
    empty: { title: 'No finished month yet', body: 'Import a bank file. Once a month in it is over, you see here how things develop.' },
  },
  tags: {
    title: 'Tags', one: 'Tag', gone: 'Deleted tag', all: 'List', lead: 'Names for what belongs together, such as a holiday. Each one adds up what it cost.',
    new: 'New tag', createIt: 'Create tag', name: 'Name', shared: (partner: string) => `You and ${partner} both see the name.`, taken: 'There is already a tag with this name.',
    search: 'Find a tag', none: (typed: string) => `No tag called “${typed}”.`, showAll: (n: number) => `Show all ${n}`,
    empty: { title: 'No tags yet', body: 'After a holiday, give those days a name, such as Italy, and see what it all cost.' },
    unused: 'Nothing tagged yet', rows: (n: number) => count(n, 'row'),
    days: (from: string, to: string) => (from === to ? dayYear(from) : `${firstOf(from, to, calendar)} to ${dayYear(to)}`),
    add: 'Add spending', nothingYet: 'Nothing is tagged yet. Add the spending of the days it was about.',
    period: {
      from: 'First day', to: 'Last day', pick: 'Pick the first and the last day. You see what was spent and choose what belongs.', backwards: 'The last day is before the first.',
      nothing: 'No spending on these days that this tag does not have yet.', more: 'Only the newest 500 are here. Choose a shorter period to see all of it.',
      tickAll: 'Tick all', tickNone: 'Tick none', anyway: 'Would have come anyway', anywayHint: 'Fixed costs, such as rent. Tick one if it belongs.',
      add: 'Add', added: (n: number) => `${count(n, 'row')} added.`,
    },
    allOf: (name: string) => `All of ${name}`, toAll: 'All tags',
    rename: 'Rename', renamed: 'Renamed.', deleteAsk: (name: string) => `Delete ${name}?`, deleteBody: 'The rows stay as they are. Only the tag goes away.', deleted: (name: string) => `${name} is deleted.`,
    addOne: 'Add a tag', findOrName: 'Find a tag, or name a new one', create: (name: string) => `Add “${name}”`, remove: (name: string) => `Remove tag ${name}`,
    added: (name: string) => `Added to ${name}.`, removed: (name: string) => `Removed from ${name}.`, onThis: 'This row has it already.',
  },

  limits: {
    set: 'Set limits', title: 'Limits', lead: 'A monthly amount for flexible costs, the same for you both. Private spending is not counted. Leave a field empty for no limit.',
    usual: (amount: number) => `Usually ${chf(amount)}`, bad: 'Enter an amount, or leave it empty.', saved: 'Limits saved.',
    of: (name: string, spent: number, limit: number) => `${name}: ${chf(spent)} of ${chf(limit)}`,
    over: (name: string, amount: string) => `${name}: ${amount} over the limit`,
  },
  shared: {
    title: 'Between you', offTitle: 'Share what you pay for both',
    offBody: 'Choose how you share, and the app adds up what each of you paid for both. One sentence then says who gives whom how much, so that you are even.', choose: 'Choose how to share',
    theyOwe: (name: string) => `${name} owes you`, youOwe: (name: string) => `You owe ${name}`, even: 'You are even', settle: 'Settled', iPaid: (name: string) => `I paid ${name}`, theyPaid: (name: string) => `${name} paid me`,
    stillTheirs: 'Still open for you to get', stillMine: 'Still open for you to pay',
    howMuch: (amount: number) => `How we got to ${chf(amount)}`, ofShared: 'What was for both of you, after sharing it', ofOnly: 'What was only for the other one', ofSettled: 'Already paid back',
    paid: 'What each of you paid for both', you: 'You', joint: 'Joint account', none: (day: string) => `Nothing to count yet. What you both pay for from ${day} on shows up here.`,
    notIn: 'Private rows are not in it, and neither is what somebody pays only for themselves. The joint account counts as paid by both, so it changes nothing between you.',
    settled: 'Settled so far', paidYou: (name: string, amount: number) => `${name} paid you ${chfExact(amount)}`, youPaid: (name: string, amount: number) => `You paid ${name} ${chfExact(amount)}`,
    removeFrom: (day: string, amount: number) => `Remove the ${chfExact(amount)} settled on ${day}`, removed: 'Removed.', noted: 'Noted.',
    how: 'How you share', half: (day: string) => `Half each, from ${day}.`, bySalary: (day: string, mine: number, name: string, theirs: number) => `By salary from ${day}: you ${mine} %, ${name} ${theirs} %.`,
    since: (day: string) => `Counted since ${day}.`, change: 'Change', changeHow: 'Change how you share',
    own: 'Everyone pays for themselves', ownNone: 'Nothing. Everything you both spend is counted.', ownChange: 'Change what everyone pays for themselves',
    ownLead: 'What you tick is not shared: each of you pays their own. It goes for all days, past ones too.',
    ownFold: (n: number) => `Everyone pays for themselves: ${n === 0 ? 'nothing' : count(n, 'category', 'categories')}`,
    first: 'How do you want to share?', both: 'You both see and change it.', way: 'How', halfName: 'Half each', halfNote: 'Each of you carries half.',
    salaryName: 'By salary', salaryNote: (mine: number, name: string, theirs: number) => `You ${mine} %, ${name} ${theirs} %, from the salaries under Ahead.`,
    salaryMissing: 'For this, both salaries have to be entered under Ahead.', toAhead: 'Enter salaries',
    from: 'From which day', fromFirst: 'What was paid before this day does not count.', fromLater: 'What was paid before this day stays counted as it is.',
    raise: (old: number | null, now: number, day: string) => old === null ? `With Save, your share is ${now} % from ${day} on.` : `With Save, your share goes from ${old} % to ${now} %, from ${day} on.`,
    again: (day: string) => `From ${day} on, everything is counted again this way.`, badDay: 'Pick a day up to today.', saved: 'Saved.',
    changedMeanwhile: (isEven: boolean) => `What is between you has changed since this window opened. ${isEven ? 'You are even now.' : 'This is the new amount.'}`,
    settleLead: 'Once the money has changed hands, note it here. The app does not pay anything.',
    amountFrom: (name: string) => `What ${name} paid you`, amountTo: (name: string) => `What you paid ${name}`, day: 'On which day',
    badAmount: 'Enter an amount such as 240.', badSettled: (day: string) => `Pick a day from ${day} to today.`,
    stop: 'Stop sharing costs', stopAsk: 'Stop sharing costs?', stopBody: 'For you both, this deletes how you share, what everyone pays for themselves, and what was settled. Your rows stay, and so does who each one was for.',
    stopIt: 'Stop sharing', stopped: 'You no longer share costs.',
    whoFor: 'Who is it for?', forBoth: 'For both', onlyMe: 'Only for me', onlyThem: (name: string) => `Only for ${name}`,
  },

  row: {
    category: 'Category', split: 'Split this row', splitEdit: 'Change the split', privacy: 'Who can see it',
    bankText: 'From the bank', account: 'Account', date: 'Date',
    all: (n: number, name: string) => `All ${n} from ${name}`, onlyRowChanged: 'Only this row changed.',
    onlyThis: 'Only this one', always: (name: string) => `Always for ${name}`,
    ask: (name: string, category: string) => `${name} goes to ${category}. For this row, or every time?`,
    affected: (n: number) => (n === 0 ? 'No earlier rows change. New ones will sort themselves.' : `${count(n, 'earlier row')} will change too. New ones will sort themselves.`),
    amounts: 'Only for similar amounts', amountsHint: (from: number, to: number) => `${chf(from)} to ${chf(to)}`,
    changed: (n: number, category: string) => (n === 1 ? `Moved to ${category}.` : `${n} rows moved to ${category}.`),
    notCardBill: 'This is not a card bill', paysCard: 'It pays a credit card', paysCardDone: 'Marked as a card bill. Only you see it now.',
    markTransfer: 'This is a transfer', notTransfer: 'This is not a transfer',
    transferNote: 'Money between your own accounts. It counts neither as income nor as spending.',
    cardNote: 'This bill pays for purchases that are already listed one by one, so it is not counted again.',
    missingCardNote: 'The card behind this bill was never imported. The bill counts as spending until it is.',
    shared: 'This is on an account you both use, so you both see it.',
    theirs: (name: string) => `Only ${name} can change who sees this row.`,
    marked: 'Marked as a transfer.', unmarked: 'Back to an ordinary row.',
  },
  privacy: {
    level: { SHARED: 'Shared', TOTAL_ONLY: 'Total only', HIDDEN: 'Hidden' } satisfies Record<Visibility, string>,
    explain: (level: Visibility, partner: string) =>
      level === 'SHARED' ? `${partner} sees everything.` : level === 'TOTAL_ONLY' ? `${partner} sees one private total for the month, after the check-in.` : `${partner} sees nothing.`,
    done: (level: Visibility, partner: string) => (level === 'SHARED' ? `${partner} can see this again.` : level === 'TOTAL_ONLY' ? 'Only its amount joins your private total.' : `Hidden from ${partner}.`),
    mark: { TOTAL_ONLY: 'Total only', HIDDEN: 'Hidden, only you see this' } as Record<string, string>,
  },
  split: {
    title: (name: string) => `Split ${name}`, part: (n: number) => `Part ${n}`, amount: 'Amount', category: 'Category',
    rest: 'The rest', restHint: 'The rest takes what is left, so it always adds up.', add: 'Add a part', removePart: (n: number) => `Remove part ${n}`,
    tooMuch: (over: number) => `That is ${chfExact(over)} too much. Lower one part.`, pick: 'Pick a category', save: 'Save split', saved: 'Split saved.',
    of: (total: number) => `of ${chfExact(total)}`, unreadable: 'Enter an amount such as 12.50.',
  },

  import: {
    title: 'Import', lead: 'Export a file from your bank and drop it anywhere on this page.', leadTouch: 'Export a file from your bank, then choose it here.',
    formats: 'camt.053 (XML) or CSV, up to 10 MB each. Files are read, never kept.',
    choose: 'Choose files', another: 'Add another file', drop: 'Drop them. The rest happens here.', reading: 'Reading your files',
    fileReady: (rows: number, fresh: number) => (fresh === 0 ? `All ${count(rows, 'row')} are already here.` : fresh === rows ? `${count(rows, 'row')}, all new.` : `${count(rows, 'row')}, ${fresh} of them new.`),
    period: (from: string, to: string) => `${from.slice(0, 4) === to.slice(0, 4) ? day(from) : dayYear(from)} to ${dayYear(to)}`,
    skipped: (n: number) => `${count(n, 'line')} left out: pending, or no date and amount.`,
    foreign: (n: number) => `${count(n, 'row')} in another currency left out. There is no exchange rate here to add ${n === 1 ? 'it' : 'them'} up.`,
    seen: 'You imported this exact file before.',
    whichAccount: 'Which account is this from?', newAccount: 'A new account', accountName: 'Name', accountKind: 'Kind', accountOwner: 'Whose is it?',
    chooseKind: 'Choose one.',
    kinds: { BANK: 'Bank account', CARD: 'Credit card', SAVINGS: 'Savings account' }, owners: { me: 'Only me', both: 'Both of us' }, createAccount: 'Add account',
    accountExists: 'This account could not be added. Check the name and try again.',
    removeFile: (name: string) => `Leave out ${name}`,
    problems: {
      'unsafe-xml': 'This file contains instructions no bank statement needs, so it was not opened. Download it again from your bank.',
      'broken-xml': 'This file is damaged. Download it again from your bank.',
      'not-camt053': 'This is XML, but not a camt.053 statement. Look for “camt.053” in your bank’s export options.',
      'no-rows': 'No bookings were found. Check the columns, or export a longer period.',
      'too-large': 'This file is larger than 10 MB. Export a shorter period.',
      'unknown-format': 'This is neither camt.053 nor CSV. Pick one of these formats in your bank’s export.',
      'iban-mismatch': 'This statement belongs to another account. Pick the right one, or add it.',
    } satisfies Record<Extract<ImportFileDto, { status: 'problem' }>['problem'], string>,
    preview: 'What will happen',
    counts: {
      fresh: ['new row', 'new rows'], known: ['already here, left alone', 'already here, left alone'],
      transfers: ['transfer or card bill', 'transfers and card bills'], sorted: ['sorted for you', 'sorted for you'], review: ['needs a quick look', 'need a quick look'],
    } as Record<string, [string, string]>,
    button: (n: number) => `Import ${count(n, 'transaction')}`, nothing: 'There is nothing new in these files.', nothingAction: 'Back to your month',
    waiting: 'Answer the question above first.',
    done: (n: number) => `${count(n, 'row')} imported.`, doneSorted: (sorted: number, transfers: number) => `${sorted} sorted ${sorted === 1 ? 'itself' : 'themselves'}${transfers ? `, ${count(transfers, 'transfer')} found` : ''}.`,
    toReview: (n: number) => `Review ${count(n, 'row')}`, allSorted: 'Everything is sorted.', toMonth: (month: string) => `See ${monthName(month)}`, undo: 'Undo this import', undone: 'Import undone. Everything is as it was.',
    history: 'Earlier imports', historyRow: (fresh: number, account: string) => (fresh ? `${count(fresh, 'row')} into ${account}` : `Nothing new for ${account}`), wasUndone: 'Undone',
    undoOne: (name: string) => `Undo the import of ${name}`,
    confirmTitle: 'Undo this import?', confirmBody: (n: number) => `${count(n, 'row')} will go, along with any sorting and splitting you did on them. If a later file contained the same rows, import it again to get them back.`, confirm: 'Undo import',
  },
  mapping: {
    purchases: 'Are these purchases?', purchasesLead: 'Nearly every amount in this file is money you received.', purchasesYes: 'Yes, I paid these', purchasesNo: 'No, I received this', paid: 'paid', received: 'received',
    title: 'Does this look right?', lead: 'These are the first bookings in your file. You only check this once per account.',
    titleOpen: 'This file needs a little help', leadOpen: 'Answer what is missing below. You only do this once per account.',
    fix: 'Something is wrong', leftOut: 'All other columns of the file are left out. Nothing else is needed.',
    date: 'Which date counts?', dateHint: 'The booking date, if there are several.',
    name: 'Where is the shop or person?', nameHint: 'Rows are sorted by this name.',
    details: 'What else do you want to keep?', detailsHint: 'You can read and search it later. It never changes the name.',
    money: 'How does the file show amounts?', oneColumn: 'One column', twoColumns: 'Out and in apart', amount: 'Amount', out: 'Money out', in: 'Money in',
    choose: 'Please choose', absent: 'Not in this file', example: (name: string, example: string) => (example ? `${name}: ${example}` : `${name} (empty)`),
    more: 'File settings', currency: 'Currency', reference: 'Bank reference', referenceHint: 'Helps to find rows that are already here.',
    column: (name: string, n: number) => name || `Column ${n}`,
    delimiter: 'Separated by', delimiters: { ';': 'Semicolon', ',': 'Comma', '\t': 'Tab', '|': 'Bar' } as Record<string, string>,
    encoding: 'Letters', encodings: { 'utf-8': 'Modern (UTF-8)', 'windows-1252': 'Older (Windows)' }, dateFormat: 'Dates look like', headerRow: 'Column names are in line',
    inverted: 'Purchases are positive in this file', use: 'Yes, this is right', useOpen: 'Go on with these rows', change: 'Check the columns',
    missing: { date: 'The date is still missing.', text: 'The shop or person is still missing.', amount: 'The amount is still missing.' },
    good: (good: number, all: number) => (good === all ? `All ${all} bookings are readable.` : `${good} of ${all} lines are bookings. The others are left out, for example totals.`), none: 'No booking is readable yet. Check the date and the amount.',
  },

  review: {
    title: 'Review', left: (n: number) => `${n} to go`, group: (n: number, total: number) => `${count(n, 'row')}, ${chfExact(total)}`,
    question: 'What was this?', accept: (category: string) => `Accept ${category}`, pick: 'Pick a category', otherLabel: 'All categories', more: 'More exactly', parts: 'More exactly, if you like',
    always: (name: string) => `Remember for ${name}`, alwaysHint: (past: number) => (past ? `Also changes ${count(past, 'earlier row')}.` : 'Next time it sorts itself.'),
    apartHint: 'Is one of them something else? Select it.', apart: (n: number) => `${count(n, 'row')} ${n === 1 ? 'has its' : 'have their'} own category.`, acceptApart: 'Accept', onlyRow: (date: string, amount: number) => `Only for ${day(date)}, ${chfExact(amount)}`, withOthers: 'Same as the others',
    split: 'Split', privacy: 'Privacy', transfer: 'It’s a transfer', undo: 'Undo', help: 'Keys', skip: 'Later', actions: 'More for this group',
    progress: (done: number, total: number) => `${done} of ${total} rows done`,
    transferQuestion: 'Which one is the other half?', transferLead: (amount: number) => `${chfExact(amount)} left one account and arrived in another. Two arrivals fit.`, noneOfThese: 'None of these',
    checking: 'Saving, and one last look.', endTitle: 'All sorted.', endBody: (rows: number, seconds: number) => `${count(rows, 'row')} in ${seconds < 90 ? count(Math.max(1, seconds), 'second') : count(Math.round(seconds / 60), 'minute')}.`,
    endRules: (n: number) => (n ? `${count(n, 'shop')} will sort ${n === 1 ? 'itself' : 'themselves'} from now on.` : ''), endMonth: (month: string) => `See ${monthName(month)}`,
    skippedTitle: (n: number) => `${count(n, 'row')} left for later.`, again: 'Look at them now',
    empty: { title: 'Nothing to review.', body: 'Every row has its place. New ones show up here after an import.', first: 'Import your first file, and what the app cannot sort shows up here.' },
    keysTitle: 'Keys', keys: [['1 – 6', 'Pick a category'], ['Enter', 'Accept'], ['C', 'All categories, with search'], ['↑ ↓', 'Move between categories'], ['← →', 'Previous or later'], ['A', 'Remember for this shop, or not'], ['S', 'Split'], ['P', 'Privacy'], ['T', 'Add a tag'], ['U', 'Undo'], ['?', 'This list']] as [string, string][],
  },

  bills: {
    title: 'Bills and contracts',
    reserve: 'Put aside',
    reserveBody: (start: number) => (start > 0 ? `a month, and start with ${chf(start)} in the pot.` : 'a month.'),
    reserveWhy: 'Then every irregular bill of the next 12 months is covered when it lands.',
    noReserve: 'No irregular bills ahead', noReserveBody: 'Once you confirm yearly, half-yearly, or quarterly bills below, you see here what to put aside.',
    timeline: 'When irregular bills land', timelineText: (items: { name: string; date: string; amount: number }[]) => items.map((i) => `${i.name}, ${chf(i.amount)}, ${dayYear(i.date)}`).join('. ') + '.',
    found: 'Are these regular bills?', foundLead: 'They look like it. Nothing counts until you say so.', yes: 'Yes, it is', no: 'No', confirmed: (n: string) => `${n} is on the list.`, dismissed: (n: string) => `${n} will not come up again.`,
    subscriptions: 'Subscriptions', subscriptionsTotal: (yearly: number) => `${chf(yearly)} a year`, regular: 'Other regular bills',
    aYear: 'a year', each: (amount: number, i: Interval) => `${chfExact(amount)} ${PER[i]}`, about: (amount: number, i: Interval) => `about ${chf(amount)} ${PER[i]}`,
    increase: (from: number, to: number, date: string) => `Went from ${chfExact(from)} to ${chfExact(to)} in ${monthName(date)}`,
    ended: (date: string) => `Possibly ended. Last seen ${day(date)}`, next: (date: string) => `Next\u00a0${day(date)}`,
    worth: 'Still worth it?', answers: ['No', 'Meh', 'Yes'] as [string, string, string], worthMine: (a: string) => `You said ${a.toLowerCase()}`, worthBoth: (a: string, partner: string, b: string) => (a === b ? `You both said ${a.toLowerCase()}` : `You said ${a.toLowerCase()}, ${partner} said ${b.toLowerCase()}`), changeAnswer: 'Change',
    notABill: 'Not a bill', tidy: 'Something here is not a bill', tidyDone: 'Done',
    contracts: 'Contracts', addContract: 'Add a contract', noContracts: 'Add a contract, and you hear about its deadline 60, 30, and 7 days before.',
    cancelBy: (by: string, end: string) => `Cancel by ${day(by)} to leave in ${monthName(end)}`, renews: 'Ends or renews on', daysLeft: (n: number) => (n === 0 ? 'Last day' : `${count(n, 'day')} left`),
    tooLate: (end: string) => `The deadline has passed. It runs on after ${dayYear(end)}`, waiting: (d: string | null) => (d ? `Cancelled. Closed once nothing is charged around ${day(d)}` : 'Cancelled. Link it to a bill to see when payments stop'), charged: (d: string) => `Cancelled, but charged again on ${day(d)}`, over: 'Cancelled, and the payments have stopped',
    letter: 'Write the letter',
    letterDialog: {
      title: (name: string) => `Cancel ${name}`, lead: (by: string) => `Send it registered, by ${dayYear(by)} at the latest.`, language: 'Language', text: 'Letter', hint: 'Fill in what stands in brackets. Nothing is stored here.',
      copy: 'Copy', copied: 'Copied.', copyFailed: 'The browser did not allow copying. Select the text and copy it yourself.', print: 'Print', sent: 'I sent it',
    },
    markCancelled: 'I cancelled it', unmark: 'Not cancelled after all', edit: 'Edit', editTitle: 'Edit contract', name: 'What is it?', notice: 'Notice period', noticeUnit: 'Days or months', days: 'days', months: 'months', linked: 'Paid with', notLinked: 'No bill', delivery: 'Seven days for the letter are already included.', removed: 'Contract removed.', saved: 'Contract saved.', deadlinePreview: (by: string) => `Cancel by ${dayYear(by)}.`,
    empty: { title: 'No regular bills yet', body: 'After three months of data, bills that repeat show up here on their own. Then you see what to put aside for the big ones.' },
  },

  savings: {
    title: 'Savings', measured: 'Measured savings so far', nothing: 'Nothing measured yet', nothingBody: 'Try one change for three months. Afterwards you see here what really stayed.', body: (n: number) => `from ${count(n, 'experiment')} that worked, after counting what moved elsewhere.`,
    running: (done: number) => (done === 0 ? 'Just started' : `${count(done, 'month')} of 3 done`), since: (from: string) => `since ${monthYear(from)}`, period: (from: string, to: string) => (from === to ? monthYear(from) : `${monthName(from)} to ${monthYear(to)}`),
    baseline: (amount: number) => `usual ${bare(amount)}`, gross: (c: string) => `Less spent on ${c}`, moreSpent: (c: string) => `More spent on ${c}`, shifted: (c: string) => `Moved to ${c}`, net: 'Really saved', netSoFar: 'Saved so far', netFailed: 'Left in the end',
    verdict: (outcome: string, gross: number, shifted: number, top: string | null, below: number) => {
      if (outcome === 'proven') return `It worked. ${below === 3 ? 'All three months' : 'Two of three months'} stayed below your usual.`
      if (outcome === 'not-proven') return shifted > 0 && top && shifted * 2 > gross ? `This one didn’t stick. ${top} absorbed ${shifted >= gross ? 'all' : 'most'} of it.` : 'This one didn’t stick. Good to know.'
      return ''
    },
    watched: (names: string[]) => (names.length ? `Watching ${list(names)} too, in case the money just moves there.` : 'No other category is being watched.'),
    chartText: (points: { month: string; actual: number }[], baseline: number | null) => `${baseline === null ? '' : `Usual: ${chf(baseline)}. `}${points.map((p) => `${monthYear(p.month)}: ${chf(p.actual)}`).join('. ')}.`,
    unusual: (month: string) => `${monthName(month)} was unusual, leave it out`, stop: 'Stop this', stopped: 'Stopped early', tooEarly: 'Not enough months before the start to compare with.', monthsMenu: 'Leave out a month',
    ideas: 'Ideas', noIdeas: 'No ideas right now. That is a good sign.', ideasLater: 'Ideas come from your own rows, once there are three complete months.', tryIt: 'Try it', notForUs: 'Not for us', declined: 'Gone for six months.', yearly: (amount: number) => `${chf(amount)} a year`,
    suggestion: (s: Suggestion): { title: string; reason: string } => {
      switch (s.type) {
        case 'unloved-subscription': return { title: `Let ${s.merchantName} go`, reason: `You both said it is not worth ${chfExact(s.perPayment)} ${PER[s.interval]}.` }
        case 'price-increase': return { title: `Ask if ${s.merchantName} is still worth it`, reason: `It went from ${chfExact(s.from)} to ${chfExact(s.to)} in ${monthName(s.date)}.` }
        case 'category-up': return { title: `Bring ${s.categoryName} back to normal`, reason: `${chf(s.actual)} in ${monthName(s.month)}, usually ${chf(s.usual)}. That is the difference if every month went like this.` }
        case 'small-purchases': return { title: `Skip ${s.merchantName} more often`, reason: `About ${s.perMonth} visits a month at ${chfExact(s.average)}, and neither of you rated them worth it.` }
      }
    },
    startTitle: 'Try it for three months', what: 'What will you do differently?', where: 'Which category should shrink?', watch: 'Where could the money go instead?', watchHint: 'If these go up, it is taken off the saving.', start: (month: string) => `Start in ${monthName(month)}`, started: 'Started. You see the first result after one full month.', own: 'Try something of your own',
    past: 'What you tried', measureNote: 'Compared with your usual month: the middle of the six months before.', goals: 'Saving for something? Savings goals', watchMore: 'Add another',
  },

  checkIn: {
    title: (month: string) => `${monthName(month)} check-in`, leave: 'Save and leave', steps: { import: 'Import', review: 'Review', rate: 'Rate', results: 'Results', goal: 'Goal', done: 'Done' }, stepOf: (n: number, name: string) => `Step ${n} of 5: ${name}`,
    importTitle: (month: string) => `Is all of ${monthName(month)} here?`, through: (d: string | null) => (d ? `up to ${day(d)}` : 'nothing yet'), complete: 'Complete', incomplete: 'Some days are missing', addFiles: 'Add files', importDone: 'Everything is here', importAnyway: 'Go on without them',
    reviewTitle: (n: number) => (n ? `${count(n, 'row')} ${n === 1 ? 'needs' : 'need'} a quick look` : 'Everything is sorted'), reviewStart: 'Sort them now', reviewWhy: 'Then the numbers of the month are right.', reviewNothing: 'Nothing to do here.', reviewLater: 'Later', next: 'Next',
    rateTitle: 'Was it worth it?', rateOf: (n: number, total: number) => `${n} of ${total}`, answers: [['Yes', 'I would buy it again'], ['Meh', 'It was fine'], ['No', 'I could have done without']] as [string, string][], rateSecret: (partner: string) => `${partner} sees your answers only after rating the same purchases.`, rateFinish: 'Finish rating', rateFinishBody: 'You can still go back and change an answer. After this, they are final.', rateDone: 'That was the last one.', rateNone: 'There is nothing to rate this month.',
    waitingTitle: (partner: string) => `Now it is ${partner}’s turn.`, waitingBody: (partner: string, started: boolean) => (started ? `${partner} has started. As soon as you have both finished, the results open here.` : `As soon as ${partner} has rated too, the results open here. Until then your answers stay with you.`), waitingAction: 'Back to your month', waitingCheck: 'Look again', resultsKept: (kept: number, month: string) => (kept >= 0 ? `You kept ${chf(kept)} in ${monthName(month)}.` : `You were ${abs(kept)} short in ${monthName(month)}.`),
    agreeYes: 'Worth it for both', agreeNo: 'Not worth it for either', agreeMeh: 'Fine, for both', differ: (names: string[]) => `You see ${list(names)} differently.`, talk: 'Worth a chat', answer: ['No', 'Meh', 'Yes'] as [string, string, string], you: 'You', agreement: (same: number, all: number) => `You agree on ${same} of ${all}.`,
    verdict: { cut: 'Neither of you values it. A good place to cut.', keep: 'You both love it. Leave it alone.', talk: 'You see it differently.' }, verdictsTitle: 'Across all your check-ins',
    toGoal: 'Pick one goal', seeResults: 'See the results again', goalTitle: 'One thing for next month', goalLead: 'Pick one. More than one rarely works.', goalOwn: 'Something of your own', goalAgain: 'Keep the one from last month', goalOwnHint: 'For example: cook on Sundays', goalSave: 'Make this our goal', goalSaved: (partner: string, mine: boolean) => (mine ? 'Your goal' : `${partner} picked this goal`), goalKeep: 'Good, let’s do that', goalChange: 'Pick another', goalNone: 'Finish without a goal',
    doneTitle: (month: string) => `${monthName(month)} is done.`, doneBody: (goal: string | null) => (goal ? `Your goal: ${goal}.` : 'See you next month.'), doneAction: 'Back to your month',
  },

  ahead: {
    tab: 'Forecast', title: 'The next 12 months', lead: 'What comes in, what goes out, and what grows, if things go on like this.', form: 'What you know', result: 'What to expect', details: 'In detail',
    salary: (name: string) => `Net salary, ${name}`, payments: (name: string) => `Payments a year, ${name}`, use: (amount: number, from: string) => `Use ${chf(amount)} from ${from}`,
    other: 'Other income a month', otherHint: 'Child allowance, rent, a side job.', spending: 'A usual month costs',
    spendingUsual: (amount: number, months: number) => `Empty counts as usual: ${chf(amount)}, ${months === 1 ? 'like your last month' : `the middle of your last ${months} months`}, without yearly bills.`,
    spendingNeeded: 'A rough number is enough. After the first import the app knows it.',
    balance: 'In your accounts today', balanceHint: 'All accounts together, with investments if you like.', balanceDate: (d: string) => `As of ${dayYear(d)}. Enter it again now and then.`,
    shared: 'You both see and change these numbers.', saved: 'Saved for both of you.', unreadable: 'Enter an amount such as 5400.',
    keep: 'In a year you keep', lose: 'In a year you are short', have: 'In a year you have',
    more: (kept: number) => (kept === 0 ? 'the same as today.' : `${abs(kept)} ${kept > 0 ? 'more' : 'less'} than today.`),
    fromImports: 'With the usual income from your imports. Enter your salaries to be exact, also for a 13th.', missing: (name: string) => `Nothing is entered for ${name}, so ${name} counts as no income.`,
    chart: 'In your accounts at the end of each month', chartKept: 'What you have kept by the end of each month',
    chartText: (months: { month: string; balance: number }[]) => `${months.map((m) => `${monthYear(m.month)}: ${chf(m.balance)}`).join('. ')}.`,
    year: 'The whole year', comesIn: 'Comes in', goesOut: 'Goes out', leftOver: 'Left over', goesOn: 'If it goes on like this', inYears: (n: number) => (n === 1 ? 'In 1 year' : `In ${n} years`),
    noGuess: 'No interest, no gains on investments, and no rising prices. Those would be guesses.',
    months: 'Month by month', month: 'Month', in: 'In', out: 'Out', left: 'Left', bare,
    billsNote: 'Yearly bills are in their month once you have confirmed them.', billsLink: 'Go to Bills',
    empty: 'Enter a salary and what a usual month costs.', emptySalary: 'Enter a salary.', emptyBody: 'Then you see here what the next 12 months bring. After your first import the app fills in what is usual.',
  },

  goals: {
    tab: 'Goals', title: 'Savings goals', lead: 'What you want to put money aside for, and whether it works out.',
    add: 'Add a savings goal', change: 'Change savings goal', both: 'You both see and change it.',
    name: 'What is it for?', amount: 'How much it costs', putAside: 'Already put aside', putAsideHint: 'Empty counts as nothing.', unreadable: 'Enter an amount such as 3000.', tooSmall: 'Enter more than 0.', negative: 'Enter 0 or more.', tooLarge: (most: number) => `Enter ${chf(most)} at most.`,
    by: 'By the end of', month: 'Month', year: 'Year',
    of: (putAside: number, amount: number) => `${chf(putAside)} of ${chf(amount)}`, until: (month: string) => `until the end of ${monthYear(month)}`,
    reached: 'All of it is put aside.', past: (missing: number) => `${chf(missing)} is still missing, and there is no whole month left.`,
    perMonth: (amount: number) => `Put aside ${chf(amount)} a month.`, enough: (amount: number) => `It works out: put aside ${chf(amount)} a month.`,
    later: (amount: number, month: string) => `Not in time: it needs ${chf(amount)} a month, and what is left over only gets there by the end of ${monthYear(month)}.`,
    never: (amount: number) => `Not in sight: it needs ${chf(amount)} a month, and what is left over does not get there, even in ten years.`,
    measured: (from: string) => `What counts is what the forecast leaves over, from ${monthYear(from)} on. What is in your accounts today does not.`,
    order: 'Goals with an earlier month come first.', noForecast: 'To see whether it works out, say what you earn and spend.', toForecast: 'Go to Forecast',
    empty: 'Nothing to save for yet.', emptyBody: 'Add a savings goal, and see what to put aside each month.',
    added: 'Savings goal added.', saved: 'Savings goal saved.', deleted: 'Savings goal deleted.', inMonth: (name: string) => `Savings goal: ${name}`,
  },

  whatIf: {
    title: 'What if', lead: 'Based on your last 12 months. Nothing here changes your data.', changes: 'What would change?', result: 'What it would mean',
    salary: 'A different salary', salaryNote: 'Enter the new net amount. Working 80\u00a0% does not mean 80\u00a0% of the net pay: deductions and taxes move in steps, so ask payroll or use a net salary calculator.', now: (amount: number) => `now ${chf(amount)}`, asToday: (amount: number) => `Empty counts as today: ${chf(amount)}`, unreadable: 'Enter an amount such as 1250.50. Until then it counts as today.', newNet: 'New net pay a month', whichSalary: 'Whose pay?', whichBill: 'Which bill?', slider: (c: string) => `How much ${c}`,
    bill: 'A different bill', billPer: (i: Interval) => `New amount ${PER[i]}`, category: 'More or less of something', percent: (n: number) => (n === 0 ? 'as today' : `${Math.abs(n)} % ${n < 0 ? 'less' : 'more'}`), about: (amount: number) => `about ${chf(amount)} a month`,
    monthly: 'Something every month', once: 'Something once', label: 'What is it?', cost: 'Costs', income: 'Brings in', direction: 'Direction', amount: 'Amount', sofar: 'A typical month', inMonth: 'In which month?', add: 'Add a change', addWhat: 'What kind of change?', remove: (n: string) => `Remove ${n}`, balance: 'In your accounts today', balanceHint: 'Needed only for the lowest balance.',
    typical: 'A typical month', worst: 'The tightest month', yearly: 'The whole year', lowest: 'Lowest balance', today: 'Today', scenario: 'What if',
    sentence: (before: number, after: number) => (before === after ? 'Add a change to see what it does to a typical month.' : `A typical month would leave you ${chf(after)} instead of ${chf(before)}.`),
    sentenceHead: 'A typical month leaves you', diff: (d: number) => (d === 0 ? 'same as today' : `${abs(d)} ${d > 0 ? 'more' : 'less'} than today`), chartText: (months: { month: string; before: number; after: number }[]) => months.map((m) => `${monthYear(m.month)}: today ${chf(m.before)}, what if ${chf(m.after)}`).join('. ') + '.',
    save: 'Save this scenario', saveAs: 'Name', saved: 'Scenario saved.', open: 'Saved scenarios', deleted: 'Scenario deleted.', untitled: 'New scenario', update: 'Save changes',
    empty: { title: 'Too early to simulate', body: 'Import at least three complete months. Then you can play with them here.' },
  },

  picker: {
    title: 'Pick a category', search: 'Search a category', hint: 'Search, for example fuel', results: 'Categories that fit', found: (n: number) => `${n} found`,
    noSpending: 'Not spending', nothing: (typed: string) => `There is no category for “${typed}”.`,
    addLead: 'Add it now? You can change it later under Household.', addAlso: (typed: string) => `None of these? Add “${typed}” as a category of its own.`,
    addFlexible: 'Add as flexible', addFixed: 'Add as fixed',
    hidden: (name: string) => `${name} is hidden.`, showAgain: 'Show it again and take it',
    back: 'Back to all categories', inGeneral: (name: string) => `${name}, in general`, everythingIn: (name: string) => `Everything in ${name}`,
    addTo: (name: string) => `Add to ${name}`, addAlsoTo: (typed: string, name: string) => `None of these? Add “${typed}” to ${name}.`,
  },

  categories: {
    title: 'Categories', lead: (partner: string) => `You and ${partner} use the same ones, and you both see their names. Open one to rename it, hide it, or add subcategories.`,
    invested: 'Invested', income: 'Income', add: 'Add a category', addIt: 'Add', addPart: 'Add a subcategory', newIn: (name: string) => `New in ${name}`,
    about: {
      FLEXIBLE: 'Different every month, and up to you.', FIXED: 'Comes back by itself, like rent or insurance.',
      INVESTED: 'Still yours, only in another form: ETFs, shares, pillar 3a. It is no spending.', INCOME: 'Money that comes in.',
    },
    name: 'Name', kind: 'What kind of cost is it?', save: 'Save', saved: 'Saved.', added: (name: string) => `${name} is added.`,
    partHint: (name: string) => `It counts into ${name}. You see it when you open ${name}.`,
    hide: 'Hide it', show: 'Show it again', hidden: 'Hidden', wasHidden: (name: string) => `${name} is hidden.`, shown: (name: string) => `${name} is back.`,
    hideHint: 'It is not offered any more, and new rows are not sorted into it. Rows that are in it stay and still count.',
    partCount: (n: number) => count(n, 'subcategory', 'subcategories'), someOf: (n: number, all: number | string) => `${n} of ${all}`, edit: 'Rename or hide', rename: 'Rename',
    parts: 'Subcategories', rest: 'Without a subcategory', count: (n: number) => `${n} categories, the same for both of you.`,
  },

  sortAgain: {
    line: (n: number) => `The app knows more shops now. ${count(n, 'row')} can go to a better place.`,
    look: 'See where', title: 'Where they would go',
    lead: (n: number, open: number) => `${open === 0 ? 'The app itself put them where they are now.' : open === n ? `${n === 1 ? 'It has' : 'They have'} no category yet.` : `${open} of them ${open === 1 ? 'has' : 'have'} no category yet. The app itself put the others where they are now.`} What one of you chose stays.`,
    rows: (n: number) => count(n, 'row'), more: (n: number) => `${n} more categories`,
    between: 'This also changes what is counted between you.',
    leaves: (names: string[]) => `Rows leave ${list(names)}, where you have a limit or a running experiment.`,
    first: 'Some rows could go to a better category. Sort them first, then this can be measured.', toReview: 'Go to Review',
    sort: 'Sort them', later: 'Not now', done: 'The rows are sorted.',
  },

  learned: {
    count: (n: number) => (n === 1 ? '1 shop sorts itself.' : `${n} shops sort themselves.`),
    lead: 'New rows from these shops sort themselves. Tap one to change where it goes.',
    search: 'Find a shop or category',
    none: (typed: string) => `Nothing here for “${typed}”.`,
    rows: (n: number) => (n === 0 ? 'Has not sorted anything by itself yet.' : `Has sorted ${count(n, 'row', 'rows')} by itself.`),
    see: 'See its rows',
    goes: 'Goes to',
    only: (range: string) => `Only for amounts: ${range}.`,
    moves: (n: number) => (n === 0 ? 'New rows go there from now on.' : `The ${n === 1 ? 'row' : `${n} rows`} it has sorted will move too. What you picked by hand stays.`),
    save: 'Save',
    saved: (shop: string, category: string) => `${shop} now goes to ${category}.`,
    theirs: (partner: string) => `${partner} taught this, so only ${partner} can change it.`,
  },

  household: {
    title: 'Household', titleFor: (a: string, b: string) => `${a} and ${b}`, accounts: 'Accounts', yours: 'yours', ours: 'both of you', through: (d: string | null) => (d ? `up to ${dayYear(d)}` : 'nothing imported yet'), partnerNote: (partner: string) => `${partner}’s own accounts are not listed here. You only see the rows ${partner} shares.`,
    rules: 'What the app has learned', noAccounts: 'No account yet. The first file you import opens one.', noRules: 'Nothing yet. Choose “Always” when you sort a row.', ruleRange: (min: number | null, max: number | null) => (min !== null && max !== null ? `${chf(min)} to ${chf(max)}` : max !== null ? `up to ${chf(max)}` : `from ${chf(min ?? 0)}`), forget: 'Forget', ruleBy: (partner: string) => `by ${partner}`, forgotten: 'Forgotten. Rows that are already sorted stay as they are.',
    look: 'Look', themes: { system: 'Like the device', light: 'Light', dark: 'Dark' }, privacy: 'Who sees what',
    changePassword: 'Change password', changePasswordBody: 'You will be logged out everywhere else.', currentPassword: 'Current password', newPassword: 'New password', savePassword: 'Save the new password', passwordChanged: 'Your password is changed. Everywhere else you are logged out.',
    money: 'Your money', onlyYou: 'Only for you',
    signedInAs: (name: string) => `Signed in as ${name}`,
  },
}

export type Words = typeof t
