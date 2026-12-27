import type { ChangeReason, Interval, NextAction, Suggestion, Visibility } from '@rappen/core'
import type { Words } from './en.ts'
import { abs, bare, chf, chfExact, count, dates, firstOf, listWith } from './format.ts'

/** Swiss spelling, without ß. One person is "du", both together are "ihr". */
export const calendar = dates({
  months: ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'],
  short: ['Jan', 'Feb', 'März', 'Apr', 'Mai', 'Juni', 'Juli', 'Aug', 'Sept', 'Okt', 'Nov', 'Dez'],
  day: (n, month) => `${n}. ${month}`,
})
const { monthName, monthYear, periodName, day, dayYear } = calendar
const list = listWith('und')
const rows = (n: number) => count(n, 'Buchung', 'Buchungen')

const PER: Record<Interval, string> = { monthly: 'im Monat', quarterly: 'im Quartal', 'half-yearly': 'im Halbjahr', yearly: 'im Jahr' }
const BILL: Record<Interval, string> = { monthly: 'monatliche', quarterly: 'vierteljährliche', 'half-yearly': 'halbjährliche', yearly: 'jährliche' }

export const t: Words = {
  app: 'Rappenspalter',
  promise: 'Zehn Minuten im Monat, und ihr wisst, was ihr ändern könnt.',
  language: { title: 'Sprache', note: (partner) => `Nur für dich. ${partner} wählt selbst.` },
  nav: { month: 'Monat', review: 'Prüfen', savings: 'Sparen', bills: 'Rechnungen', spending: 'Ausgaben', ahead: 'Plan', import: 'Import', safety: 'Sicherheit', household: 'Haushalt', logout: 'Abmelden', main: 'Hauptmenü', skip: 'Zum Inhalt' },
  common: {
    importFile: 'Datei importieren',
    cancel: 'Abbrechen', close: 'Schliessen', save: 'Speichern', undo: 'Rückgängig', retry: 'Nochmals versuchen', back: 'Zurück', remove: 'Entfernen', delete: 'Löschen', loading: 'Einen Moment',
    around: (date) => `um den ${date}`,
  },

  errors: {
    'login-failed': 'E-Mail und Passwort passen nicht zusammen. Prüfe beides und versuche es nochmals.',
    'too-many-attempts': 'Zu viele Versuche. Warte eine Minute und versuche es nochmals.',
    'signed-out': 'Du bist abgemeldet. Melde dich an, um weiterzumachen.',
    'not-found': 'Das gibt es nicht mehr. Geh zurück und wähle etwas anderes.',
    invalid: 'Das hat nicht gepasst. Prüfe deine Eingabe und versuche es nochmals.',
    'file-too-large': 'Das ist zu viel auf einmal: 10 MB pro Datei, 40 MB zusammen. Nimm weniger Dateien oder einen kürzeren Zeitraum.',
    'splits-do-not-balance': 'Die Teile ergeben zusammen nicht den ganzen Betrag.',
    'transfer-is-shared': 'Überträge zählen in keinem Total, es gibt also nichts zu verbergen.',
    'import-not-ready': 'Bei einer Datei fehlt noch eine Antwort. Es wurde nichts importiert.',
    'already-running': 'In dieser Kategorie probiert ihr schon etwas aus. Lasst das zuerst fertig werden.',
    'baseline-too-short': 'Es fehlt noch ein Vergleich. Importiere zuerst mindestens drei ganze Monate.',
    'not-ready': 'Dieser Schritt ist noch nicht offen. Lade die Seite neu, um zu sehen, wo ihr beide steht.',
    'setup-code-wrong': 'Das ist nicht der Einrichtungscode. Er steht in den Einstellungen des Servers, als SETUP_CODE.',
    'phone-code-wrong': 'Dieser Code passt nicht. Die App zeigt jede halbe Minute einen neuen, und ein Notfallcode gilt nur einmal.',
    'code-wrong': 'Dieser Code gilt nicht mehr oder enthält einen Tippfehler. Prüfe ihn oder lass dir einen neuen geben.',
    'proof-needed': 'Zeig zuerst, dass du es bist.',
    'password-wrong': 'Das ist nicht dein aktuelles Passwort.',
    'password-weak': 'Dieses Passwort ist zu leicht zu erraten. Nimm mehrere Wörter, die nicht zusammengehören.',
    'password-outdated': 'Dieses Passwort ist fürs Internet zu leicht zu erraten. Setze mit «Passwort vergessen?» ein neues.',
    'link-wrong': 'Dieser Link gilt nicht mehr. Er funktioniert einmal, 30 Minuten lang. Verlange einen neuen.',
    'name-taken': 'Hier gibt es schon eine Kategorie mit diesem Namen.',
    'email-taken': 'Diese E-Mail wird hier schon verwendet. Nimm eine andere.',
    'balance-changed': 'Was zwischen euch offen ist, hat sich geändert. Es wurde nichts notiert. Prüfe den neuen Betrag.',
    'too-late-to-undo': 'Das lässt sich nicht mehr rückgängig machen: Seither wurde noch etwas eingetragen.',
    unexpected: 'Bei uns ist etwas schiefgegangen. Es wurde nichts geändert. Versuche es nochmals.',
    offline: 'Die App erreicht ihren Server nicht. Prüfe, ob er läuft, und versuche es nochmals.',
  },
  errorTitle: 'Das konnte nicht geladen werden',
  crashed: { title: 'Diese Seite ist gestolpert', body: 'Deinen Daten ist nichts passiert. Lade neu, um weiterzumachen.', action: 'Neu laden' },
  notFound: { title: 'Hier ist nichts', body: 'Diese Adresse führt nirgendwohin.', action: 'Zu deinem Monat' },

  login: {
    title: 'Schön, dich zu sehen.',
    email: 'E-Mail', password: 'Passwort', submit: 'Anmelden',
    demo: 'Schau dich um', demoBody: 'Lea und Marco sind erfunden, und ihr Geld auch.',
    openDemo: 'Diese Kopie gehört nur dir und wird nach einem Tag gelöscht. Bitte importiere keine eigenen Dateien.',
    as: (name) => `Weiter als ${name}`, or: 'Oder mit deinem Passwort',
    forgot: 'Passwort vergessen?',
    stay: '14 Tage angemeldet bleiben', stayHint: 'Nur wenn sonst niemand diesen Computer benutzt.',
    ended: 'Nach 15 Minuten ohne Aktivität wurdest du abgemeldet.',
    stillThere: 'Bist du noch da?', stillThereBody: 'In weniger als einer Minute wirst du abgemeldet, damit niemand sonst euer Geld sieht.', here: 'Ich bin da',
  },
  secondStep: {
    title: 'Dein Handy als zweiter Schlüssel', why: 'Diese App ist im Internet. Darum fragt sie neben dem Passwort nach einem Code, den nur dein Handy kennt.',
    needsApp: 'Du brauchst eine Authenticator-App auf dem Handy, zum Beispiel Google Authenticator, 2FAS oder «Passwörter» auf dem iPhone.', haveApp: 'Ich habe eine',
    scan: 'Scanne das mit der App:', picture: 'Bild für die Authenticator-App', openHere: 'Auf diesem Handy öffnen', orType: 'Oder tippe diesen Schlüssel in der App ein:',
    code: 'Code aus der App', codeHint: 'Sechs Ziffern. Die App zeigt jede halbe Minute neue.', confirm: 'Code prüfen',
    enterTitle: 'Und jetzt der Code', enterBody: 'Öffne die Authenticator-App auf deinem Handy. Sie zeigt sechs Ziffern für Rappenspalter.',
    useRecovery: 'Ich habe mein Handy nicht', useApp: 'Doch die App benutzen', recoveryCode: 'Notfallcode', recoveryBody: 'Nimm einen der Notfallcodes, die du aufbewahrt hast. Jeder gilt einmal.',
    codesTitle: 'Für den Tag, an dem dein Handy weg ist', codesBody: 'Mit einem dieser Codes kommst du trotzdem hinein. Jeder gilt einmal. Sie werden nur jetzt gezeigt. Bewahre sie bei deinen wichtigen Papieren auf, nicht auf dem Handy.',
    copy: 'Kopieren', copied: 'Kopiert', save: 'Als Datei speichern', kept: 'Ich habe sie sicher aufbewahrt', done: 'Fertig',
  },

  reset: {
    forgotTitle: 'Passwort vergessen?', forgotBody: 'Wir schicken dir einen Link, mit dem du ein neues wählst.', send: 'Link schicken',
    sentTitle: 'Schau in dein Postfach', sentBody: 'Wenn es zu dieser E-Mail hier ein Login gibt, ist ein Link unterwegs. Er gilt 30 Minuten. Nichts da? Schau im Spam-Ordner nach.',
    tooMany: 'Zu viele Anfragen im Moment. Schau in dein Postfach, auch im Spam-Ordner: Vielleicht ist schon ein Link da. Sonst versuche es in einer Stunde nochmals.',
    noMail: 'Diese App kann keine Mails verschicken. Wer sie betreibt, kann einen Link für ein neues Passwort erstellen. Wie das geht, steht im README.',
    title: 'Wähle ein neues Passwort', body: 'Danach bist du überall abgemeldet.', another: 'Schick mir einen neuen Link',
    doneTitle: 'Dein neues Passwort gilt', doneBody: 'Melde dich jetzt damit an.',
  },

  safety: {
    title: 'Login und Sicherheit', lead: 'Dein Passwort, dein Handy als zweiter Schlüssel und wo du angemeldet bist.',
    login: 'So meldest du dich an', codes: 'Notfallcodes',
    secondStep: 'Dein Handy als zweiter Schlüssel', on: 'Eingeschaltet: Ein Login braucht dein Passwort und einen Code vom Handy.',
    offer: 'Möchtest du dein Handy als zweiten Schlüssel? Dann kommt niemand mehr nur mit deinem Passwort hinein, und das Einrichten dauert eine Minute.',
    codesLeft: (n) => (n === 1 ? 'Es ist noch ein Notfallcode übrig.' : `Es sind noch ${n} Notfallcodes übrig.`),
    setUp: 'Einrichten', newPhone: 'Anderes Handy benutzen', newCodes: 'Neue Notfallcodes erstellen', turnOff: 'Ausschalten', offBody: 'Danach genügt dein Passwort allein, um hineinzukommen.',
    prove: 'Zeig zuerst, dass du es bist.', oldCodes: 'Der Server hat ein neues Geheimnis. Bitte mach neue Notfallcodes, denn die alten gelten bald nicht mehr.', codeOrRecovery: 'Code aus der App oder ein Notfallcode',
    devices: 'Wo du angemeldet bist', here: 'hier', since: (at, address) => `seit ${at}, von ${address}`,
    lastUsed: (at, from) => `zuletzt benutzt ${at}, von ${from}`, end: 'Abmelden', endOne: (device) => `${device} abmelden`, ended: 'Dieses Login ist beendet.', devicesNote: '«Abmelden» im Menü beendet alle auf einmal.',
    backups: 'Backups des Servers', lastBackup: (at) => `Das letzte gute ist vom ${at}. Jeden Tag kommt eines dazu.`, noBackup: 'Es gibt noch keines. Das erste entsteht gleich nach dem Start.', backupLate: 'Seit mehr als einem Tag gibt es kein gutes Backup. Wer den Server betreibt, sollte nachsehen.',
    events: 'Was passiert ist', noEvents: 'Noch nichts.', more: (n) => `${n} weitere zeigen`, eventsNote: 'Nur du siehst das. Es wird spätestens nach 90 Tagen gelöscht. Etwas davon warst nicht du? Ändere dein Passwort.',
    kinds: { login: 'Angemeldet', 'wrong-password': 'Falsches Passwort', 'wrong-code': 'Falscher Code', 'password-only': 'Richtiges Passwort, aber der Code fehlte', 'password-outdated': 'Richtiges Passwort, aber zu einfach für einen Server', 'recovery-code': 'Notfallcode benutzt', 'password-changed': 'Passwort geändert', 'reset-asked': 'Link für ein neues Passwort verschickt', 'password-reset': 'Neues Passwort per Link gesetzt', 'second-step-on': 'Handy als zweiter Schlüssel eingerichtet', 'second-step-off': 'Zweiter Schlüssel ausgeschaltet', 'new-codes': 'Neue Notfallcodes', invited: 'Code für die andere Person erstellt', 'invite-withdrawn': 'Diesen Code zurückgezogen', 'partner-joined': 'Die andere Person ist beigetreten', 'session-moved': 'Eine Anmeldung kam aus einem anderen Browser', 'session-ended': 'Andere Anmeldung beendet', 'logged-out': 'Überall abgemeldet' },
  },

  setup: {
    title: 'Einrichtung', leave: 'Später fertig machen', next: 'Weiter', later: 'Das mache ich später', goOn: 'Ohne weitere Datei weiter', again: 'Einrichtung nochmals durchgehen',
    steps: { you: 'Du', partner: 'Zu zweit', accounts: 'Konten', settings: 'Einstellungen', import: 'Erste Datei', salary: 'Lohn', ready: 'Bereit' },
    stepOf: (n, all, name) => `Schritt ${n} von ${all}: ${name}`,
    youTitle: 'Willkommen. Wer bist du?', youBody: 'Das dauert etwa fünf Minuten. Alles bleibt auf diesem Computer.', youBodyServer: 'Das dauert etwa fünf Minuten. Alles bleibt auf diesem Server.', setupCode: 'Einrichtungscode', setupCodeHint: 'Er steht in den Einstellungen dieses Servers, als SETUP_CODE.',
    yourName: 'Dein Vorname', emailHint: 'Nur für die Anmeldung. Es wird nie etwas dorthin geschickt.', emailHintMail: 'Für die Anmeldung und für Mails zu deinem Login. Nie etwas über Geld.',
    passwordHint: (n) => `Mindestens ${n} Zeichen.`, showPassword: 'Passwort anzeigen',
    noReset: 'Bewahre es sicher auf. Wenn du es vergisst, kann nur helfen, wer diese App betreibt.', passwordIdea: 'Am besten sind mehrere Wörter, die nicht zusammengehören.',
    partnerTitle: 'Mit wem teilst du dein Geld?', partnerBody: 'Ein Name genügt vorerst. Das Passwort wählt die andere Person später selbst, du siehst es nie.', partnerName: 'Vorname der anderen Person',
    accountsTitle: 'Welche Konten benutzt ihr?', accountsBody: (partner) => `Erfasse die, die du importieren willst: euer gemeinsames Konto, dein eigenes, deine Kreditkarte. Die eigenen Konten von ${partner} erfasst ${partner} selbst.`,
    iban: 'IBAN (freiwillig)', ibanHint: 'Damit erkennt die App Dateien von diesem Konto von selbst.', ibanWrong: 'Diese IBAN ist unvollständig oder enthält einen Tippfehler.',
    another: 'Noch ein Konto erfassen', removeOne: (name) => `${name} entfernen`, removed: (name) => `${name} ist entfernt.`,
    settingsTitle: (partner) => `Was ${partner} sieht`, settingsBody: (partner) => `Gemeinsame Konten seht ihr immer beide. Buchungen von deinen eigenen Konten sind zuerst auch geteilt, und du bestimmst bei jeder, was ${partner} sieht.`,
    settingsHow: 'Öffne dafür eine Buchung und wähle eine Stufe. Das geht jederzeit.',
    importTitle: 'Deine erste Datei von der Bank',
    importHow: ['Melde dich im E-Banking an und suche bei deinen Buchungen nach «Export» oder «Download».', 'Wähle camt.053, wenn deine Bank das anbietet, sonst CSV.', 'Nimm wenn möglich die letzten zwölf Monate. Drei genügen für den Anfang, mit mehr findet die App auch jährliche Rechnungen.'],
    salaryTitle: 'Was verdienst du?', salaryBody: (partner) => `Damit sagt die App eure nächsten 12 Monate voraus. Du findest das unter Plan und kannst es dort jederzeit ändern. ${partner} sieht diese Zahlen auch und kann den eigenen Lohn ergänzen.`,
    readyTitle: (name) => `Alles bereit, ${name}.`, readyBody: 'Ab jetzt dauert es zehn Minuten, einmal im Monat.', finish: 'Zu deinem Monat',
    routine: [['Import', 'Ihr ladet beide die neusten Dateien von der Bank. Was schon da ist, kommt nie doppelt dazu.'], ['Prüfen', 'Ordnet die paar Geschäfte ein, die die App noch nicht kennt. Sie merkt sie sich.'], ['Rückblick', 'Sagt, was es wert war, schaut euch die Antworten zusammen an und wählt ein Ziel.']],
    inviteTitle: (partner) => `${partner} dazuholen`, inviteBody: (partner) => `${partner} braucht einmal einen Code, um ein eigenes Passwort zu wählen.`,
    openCode: (partner, until) => `Ein Code für ${partner} ist noch offen, bis ${until}. Zur Sicherheit wird er nur einmal gezeigt.`, withdraw: 'Zurückziehen', withdrawn: 'Der Code gilt nicht mehr.', newCode: 'Neuen Code erstellen',
    makeCode: (partner) => `Code für ${partner} erstellen`, codeHowServer: (partner, days) => `Gib ihn ${partner} persönlich oder am Telefon. Auf der Anmeldeseite führt «Ich habe einen Code» hinein. Er gilt einmal, ${days} Tage lang. Ein neuer Code ersetzt ihn.`,
    codeHow: (partner, days) => `Schreib ihn für ${partner} auf. Auf der Anmeldeseite dieses Computers führt «Ich habe einen Code» hinein. Er gilt einmal, ${days} Tage lang. Ein neuer Code ersetzt ihn.`,
    handOver: (partner) => `${partner} ist jetzt da`,
    haveCode: 'Ich habe einen Code', joinTitle: 'Schön, dass du da bist.', joinBody: 'Wähle dein eigenes Passwort. Niemand sonst erfährt es.', code: 'Code', join: 'Mitmachen', toLogin: 'Zur Anmeldung',
  },

  year: {
    title: 'Jahresrückblick', link: (year) => `Das ganze Jahr ${year}`, go: (year) => `Zu ${year}`, keys: 'Die Pfeiltasten links und rechts wechseln das Jahr.',
    kept: 'Euch blieben', keptTail: (year, soFar) => `${soFar ? 'bisher ' : ''}im Jahr ${year}.`,
    short: () => 'Ihr habt', shortTail: (year, soFar) => `mehr ausgegeben, als hereinkam, ${soFar ? 'bisher ' : ''}im Jahr ${year}.`,
    counted: (months) => (months === 1 ? 'Aus einem abgeschlossenen Monat.' : `Aus ${months} abgeschlossenen Monaten.`),
    months: 'Monat für Monat',
    compared: (months, before) => `Verglichen mit ${before}, über die ${months} Monate, die beide Jahre haben`,
    nothingToCompare: 'Noch gibt es nichts zu vergleichen: Dafür braucht es drei Monate, die beide Jahre haben.',
    unsorted: (amount) => `${chf(amount)} aus den verglichenen Monaten sind noch in keiner Kategorie. Das hier kann sich also noch ändern.`,
    nothingChanged: (before) => `Gegenüber ${before} hat sich wenig geändert.`,
    was: (actual, before, prior) => `${chf(actual)}, ${before} waren es ${chf(prior)}`,
    worth: 'Was sich gelohnt hat', worthAside: 'Geschäfte, die ihr beide bewertet habt', worthNone: 'Zu keinem Geschäft gibt es in den Rückblicken dieses Jahres genug Antworten von euch beiden.',
    saved: 'Was ihr gespart habt', cameIn: 'Hereingekommen', wentOut: 'Ausgegeben', stayed: 'Geblieben', missing: 'Gefehlt',
    proven: (amount, year) => `Experimente, die ${year} zu Ende gingen, haben ${chf(amount)} Ersparnis belegt. So viel weniger wurde ausgegeben, es ist kein zusätzliches Geld obendrauf.`,
    provenNone: (year) => `Kein Experiment, das ${year} zu Ende ging, hat eine Ersparnis belegt.`,
    tagsAside: 'Gemeinsame Ausgaben',
    empty: { title: 'Noch kein Jahr zum Zurückschauen', body: 'Importiert eine Bankdatei. Sobald ein Monat darin vorbei ist, erscheint hier das Jahr.' },
  },
  overview: {
    kept: 'Euch blieben', short: 'Euch fehlten', keptSoFar: 'Bisher bleiben euch', shortSoFar: 'Bisher fehlen euch',
    inMonth: (month, difference) => {
      const place = `im ${monthName(month)}`
      if (difference === null) return `${place}.`
      if (Math.abs(difference) < 2000) return `${place}, etwa wie üblich.`
      return `${place}, ${abs(difference)} ${difference > 0 ? 'mehr' : 'weniger'} als üblich.`
    },
    soFar: (month) => `im ${monthName(month)}. Der Monat ist noch nicht vorbei.`,
    mayHide: 'Verborgene Ausgaben sind hier vielleicht nicht dabei.',
    previous: (month) => `Zu ${monthYear(month)}`, next: (month) => `Zu ${monthYear(month)}`,
    keys: 'Mit den Pfeiltasten links und rechts wechselst du den Monat.',
    chartTitle: 'Was übrig bleibt, Monat für Monat',
    square: (amount) => `Ein Häuschen sind ${chf(amount)}.`,
    usual: (amount) => `Die gestrichelte Linie zeigt, was üblich ist: ${chf(amount)}.`,
    chartText: (months) => `Was pro Monat übrig bleibt. ${months.map((m) => `${monthYear(m.month)}: ${chf(m.kept)}`).join('. ')}.`,
    spent: 'Wohin es ging', spentTotal: (amount) => `${chf(amount)} ausgegeben`,
    fixed: 'Fest', flexible: 'Flexibel', unsorted: 'Noch nicht eingeordnet', private: 'Privat',
    goal: 'Euer Ziel diesen Monat',
    invested: (invested, kept) => (invested < 0 ? `${abs(invested)} kamen aus euren Anlagen. Das ist kein Einkommen.` : invested <= kept ? `${chf(invested)} davon sind angelegt.` : `${chf(invested)} gingen in Anlagen. Das ist keine Ausgabe.`),
    double: {
      title: 'Wurde das doppelt belastet?', lead: 'Gleiches Geschäft, gleicher Betrag, innert drei Tagen. Zwei Billette für zwei Personen sehen auch so aus.',
      row: (amount, first, second) => `${chfExact(amount)} ${first === second ? `zweimal am ${day(first)}` : `am ${first.slice(0, 7) === second.slice(0, 7) ? `${Number(first.slice(8))}.` : day(first)} und am ${day(second)}`}`,
      fine: 'Beides stimmt', claim: 'Zurückfordern', waiting: (amount) => `Ihr bekommt ${chfExact(amount)} zurück. Das verschwindet, sobald die Rückzahlung importiert ist.`, settled: 'Ist erledigt',
      saidFine: 'Gut. Beide Belastungen bleiben.', saidClaimed: (name) => `Notiert. Schreib an ${name}. Das bleibt hier, bis die Rückzahlung da ist.`,
    },
    changed: 'Was sich geändert hat', nothingChanged: 'Nichts fällt auf. Ein Monat wie die anderen.',
    tooEarly: 'Nach drei Monaten gibt es genug zum Vergleichen.',
    usualTick: 'Üblicher Betrag',
    allRows: 'Alle Buchungen dieses Monats',
    more: (n) => `${n} kleinere zeigen`, fewer: 'Weniger zeigen',
    privateOpen: (mine, partner) =>
      mine === 0
        ? `Wenn ihr beide den Rückblick abschliesst, kommt vielleicht ein privates Total von ${partner} zu diesem Monat dazu.`
        : `Deine privaten Ausgaben sind ${chf(mine)}. ${partner} sieht diese eine Zahl, sobald ihr beide den Rückblick abgeschlossen habt.`,
    privateClosed: (mine, partner, name) =>
      mine === 0 && partner === 0
        ? 'Niemand von euch hatte private Ausgaben.'
        : `Private Ausgaben sind in den Totalen dabei: ${list([...(mine ? [`${chf(mine)} von dir`] : []), ...(partner ? [`${chf(partner)} von ${name}`] : [])])}.`,
    empty: { title: 'Fang mit einer Datei von der Bank an', body: 'Zieh einen Export deiner Bank hierher, und dein erster Monat erscheint.' },
  },
  change: {
    amount: (difference) => `${abs(difference)} ${difference > 0 ? 'mehr' : 'weniger'}`,
    reason: (r: ChangeReason): string => {
      switch (r.type) {
        case 'new-merchant': return `${r.merchantName} ist neu diesen Monat: ${chf(r.amount)}.`
        case 'merchant-more': return `Vor allem ${r.merchantName}, ${chf(r.amount)} mehr als üblich.`
        case 'merchant-less': return `Vor allem ${r.merchantName}, ${chf(r.amount)} weniger als üblich.`
        case 'merchant-gone': return `Diesen Monat nichts von ${r.merchantName}.`
        case 'more-often': return r.count > r.usualCount ? `${count(r.count, 'Einkauf', 'Einkäufe')} statt wie üblich ${r.usualCount}.` : 'So viele Einkäufe wie üblich, aber grössere.'
        case 'less-often': return r.count < r.usualCount ? `${count(r.count, 'Einkauf', 'Einkäufe')} statt wie üblich ${r.usualCount}.` : 'So viele Einkäufe wie üblich, aber kleinere.'
        case 'irregular-bill': return `Die ${BILL[r.interval]} Rechnung von ${r.merchantName} ist gekommen: ${chf(r.amount)}.`
        case 'refund': return `${r.merchantName} hat ${chf(r.amount)} zurückgezahlt.`
      }
    },
  },
  action: {
    text: (a: NextAction, partner: string): string => {
      switch (a.type) {
        case 'import': return `Die Dateien für ${monthName(a.month)} fehlen.`
        case 'review': return `${rows(a.count)} ${a.count === 1 ? 'braucht' : 'brauchen'} einen kurzen Blick.`
        case 'check-in': return a.partnerDone ? `${partner} ist mit Bewerten fertig. Dein Teil dauert etwa zehn Minuten.` : `Der ${monthName(a.month)} ist vorbei. Schaut zusammen zurück, in etwa zehn Minuten.`
        case 'waiting': return `Dein Teil vom ${monthName(a.month)} ist fertig. Jetzt ist ${partner} dran.`
        case 'contract': return `Entscheidet bis ${day(a.cancelBy)} über ${a.name}.`
        case 'suggestion': return a.rise ? `${a.rise.category} lag im ${monthName(a.rise.month)} ${chf(a.rise.above)} über dem Üblichen. Dafür gibt es eine Idee.` : `Es gibt eine Idee, die ${chf(a.yearly)} im Jahr sparen könnte.`
        case 'none': return 'Nichts zu tun. Bis nächsten Monat.'
      }
    },
    button: (a: NextAction): string => {
      switch (a.type) {
        case 'import': return 'Dateien importieren'
        case 'review': return 'Jetzt prüfen'
        case 'check-in': return `Rückblick ${monthName(a.month)} ${a.started ? 'fortsetzen' : 'beginnen'}`
        case 'waiting': return ''
        case 'contract': return 'Verträge ansehen'
        case 'suggestion': return 'Idee ansehen'
        case 'none': return ''
      }
    },
  },

  rows: {
    title: 'Buchungen', titleIn: (category, period) => (period ? `${category} ${period.length === 4 ? periodName(period) : `im ${periodName(period)}`}` : category),
    search: 'Suche', searchHint: 'Geschäft oder Text', month: 'Monat oder Jahr', category: 'Kategorie', allMonths: 'Alle Monate', wholeYear: (year) => `Ganzes ${year}`, allCategories: 'Alle Kategorien',
    summary: (n, total, isOneThing) => `${rows(n)}, ${chfExact(total)}${isOneThing ? '' : ' ohne Überträge'}`, page: (from, to) => `${from} bis ${to} werden gezeigt`,
    save: 'Als CSV speichern', saveHint: 'Für eine Tabelle oder die Steuererklärung. Darin sind genau diese Buchungen, auch die, die nur du siehst.',
    unsorted: 'Noch nicht eingeordnet',
    show: 'Zeigen', types: { spending: 'Ausgaben', income: 'Einkommen', all: 'Alles' }, where: 'Wohin es ging',
    filters: 'Filter', moreFilters: 'Mehr Filter', fewerFilters: 'Weniger Filter', clear: 'Alle Filter löschen', remove: (what) => `Filter entfernen: ${what}`,
    from: 'Ab Tag', to: 'Bis Tag', min: 'Mindestens', max: 'Höchstens', account: 'Konto', allAccounts: 'Alle Konten', sharedBy: (partner) => `Von ${partner} geteilt`,
    order: 'Reihenfolge', newest: 'Neuste zuerst', largest: 'Grösste zuerst',
    anyTag: 'Alle Etiketten',
    chips: { tag: (name) => `Etikett ${name}`, from: (d) => `ab ${d}`, to: (d) => `bis ${d}`, min: (amount) => `mindestens ${amount}`, max: (amount) => `höchstens ${amount}` },
    type: { transfer: 'Übertrag', 'card-bill': 'Kartenrechnung, die Einkäufe sind einzeln aufgeführt', 'missing-card': 'Karte, Details fehlen' },
    split: (n) => `In ${n} geteilt`,
    more: 'Nächste 100 Buchungen', newer: 'Vorherige 100 Buchungen',
    empty: { title: 'Keine Buchung passt', body: 'Versuche einen anderen Monat oder lösche die Suche.', action: 'Alles löschen' },
  },
  trends: {
    see: (month) => `${monthName(month)} ansehen`, whatIn: (month) => `Was war es im ${monthName(month)}?`, calm: (n) => `${n} zeigen, die gleich geblieben sind`,
    title: 'Verlauf', lead: 'Wie sich euer Geld bewegt hat, in abgeschlossenen Monaten.', link: 'Zum ganzen Verlauf', over: 'Im Verlauf',
    period: 'Zeitraum', months: (n) => `${n} Monate`, missing: 'Für diesen Monat fehlt eine Datei', open: (month) => `${monthName(month)} öffnen`,
    in: 'Eingenommen', out: 'Ausgegeben', kept: 'Übrig', balance: 'Auf euren Konten',
    flow: 'Einnahmen und Ausgaben', flowHint: 'Die Säule zeigt, was ihr ausgegeben habt, die Linie darüber, was hereinkam. Der Abstand dazwischen ist, was übrig blieb.',
    categories: 'Kategorie für Kategorie', categoriesHint: 'Grün sind die letzten drei Monate. Darunter steht, wie sie sich von den Monaten davor unterscheiden. Jedes Bild hat seinen eigenen Massstab.',
    order: 'Reihenfolge', largest: 'Grösste zuerst', changed: 'Am meisten verändert', all: 'Alle Kategorien',
    average: (amount) => `${chf(amount)} im Monat`, averageTail: 'im Monat, im Durchschnitt', total: (amount, n) => `${chf(amount)} in ${count(n, 'Monat', 'Monaten')}`,
    change: (by) => `${abs(by)} im Monat ${by > 0 ? 'mehr' : 'weniger'} als davor`, same: 'Etwa gleich viel wie davor', tooEarly: 'Noch zu früh für einen Vergleich',
    monthly: 'Monat für Monat', spent: 'Ausgegeben', compare: 'Mit dem Vorjahr vergleichen', yearBefore: 'Vorjahr', usual: (amount) => `Die gestrichelte Linie zeigt einen üblichen Monat: ${chf(amount)}.`,
    shops: 'Wo ihr es ausgegeben habt', purchases: (n, each) => `${count(n, 'Einkauf', 'Einkäufe')}${n > 1 ? `, je etwa ${chf(each)}` : ''}`, allRows: 'Alle Buchungen',
    table: 'Als Tabelle zeigen', hideTable: 'Tabelle ausblenden',
    empty: { title: 'Noch kein abgeschlossener Monat', body: 'Importiert eine Bankdatei. Sobald ein Monat darin vorbei ist, seht ihr hier, wie es sich entwickelt.' },
  },
  tags: {
    title: 'Etiketten', one: 'Etikett', gone: 'Gelöschtes Etikett', all: 'Liste', lead: 'Namen für das, was zusammengehört, zum Beispiel Ferien. Jedes zählt zusammen, was es gekostet hat.',
    new: 'Neues Etikett', createIt: 'Etikett anlegen', name: 'Name', shared: (partner) => `Den Namen seht ihr beide, du und ${partner}.`, taken: 'Ein Etikett mit diesem Namen gibt es schon.',
    search: 'Etikett suchen', none: (typed) => `Kein Etikett heisst «${typed}».`, showAll: (n) => `Alle ${n} zeigen`,
    empty: { title: 'Noch keine Etiketten', body: 'Gebt nach den Ferien diesen Tagen einen Namen, etwa Italien, und seht, was alles zusammen gekostet hat.' },
    unused: 'Noch nichts dabei', rows: (n) => rows(n),
    days: (from, to) => (from === to ? dayYear(from) : `${firstOf(from, to, calendar)} bis ${dayYear(to)}`),
    add: 'Ausgaben hinzufügen', nothingYet: 'Noch ist nichts dabei. Füge die Ausgaben der Tage hinzu, um die es ging.',
    period: {
      from: 'Erster Tag', to: 'Letzter Tag', pick: 'Wähle den ersten und den letzten Tag. Du siehst, was ausgegeben wurde, und wählst, was dazugehört.', backwards: 'Der letzte Tag liegt vor dem ersten.',
      nothing: 'An diesen Tagen gibt es keine Ausgaben, die noch fehlen.', more: 'Hier stehen nur die neuesten 500. Wähle einen kürzeren Zeitraum, um alles zu sehen.',
      tickAll: 'Alle ankreuzen', tickNone: 'Keine ankreuzen', anyway: 'Wäre sowieso angefallen', anywayHint: 'Fixkosten wie die Miete. Kreuze an, was dazugehört.',
      add: 'Hinzufügen', added: (n) => `${rows(n)} hinzugefügt.`,
    },
    allOf: (name) => `Alles von ${name}`, toAll: 'Alle Etiketten',
    rename: 'Umbenennen', renamed: 'Umbenannt.', deleteAsk: (name) => `${name} löschen?`, deleteBody: 'Die Buchungen bleiben, wie sie sind. Nur das Etikett verschwindet.', deleted: (name) => `${name} ist gelöscht.`,
    addOne: 'Etikett hinzufügen', findOrName: 'Etikett suchen oder ein neues benennen', create: (name) => `«${name}» anlegen`, remove: (name) => `Etikett ${name} entfernen`,
    added: (name) => `Zu ${name} hinzugefügt.`, removed: (name) => `Aus ${name} entfernt.`, onThis: 'Diese Buchung hat es schon.',
  },

  limits: {
    set: 'Limiten setzen', title: 'Limiten', lead: 'Ein Betrag pro Monat für flexible Kosten, für euch beide gleich. Private Ausgaben zählen nicht mit. Ein leeres Feld heisst: keine Limite.',
    usual: (amount) => `Üblich sind ${chf(amount)}`, bad: 'Gib einen Betrag ein oder lass das Feld leer.', saved: 'Limiten gespeichert.',
    of: (name, spent, limit) => `${name}: ${chf(spent)} von ${chf(limit)}`,
    over: (name, amount) => `${name}: ${amount} über der Limite`,
  },
  shared: {
    title: 'Zwischen euch', offTitle: 'Teilt, was ihr für beide bezahlt',
    offBody: 'Wählt, wie ihr teilt, und die App zählt zusammen, was jede Person für beide bezahlt hat. Ein Satz sagt dann, wer wem wie viel gibt, damit ihr quitt seid.', choose: 'Aufteilung wählen',
    theyOwe: (name) => `${name} gibt dir noch`, youOwe: (name) => `Du gibst ${name} noch`, even: 'Alles ausgeglichen', settle: 'Ausgeglichen', iPaid: (name) => `Ich habe ${name} bezahlt`, theyPaid: (name) => `${name} hat mich bezahlt`,
    stillTheirs: 'Bekommst du noch', stillMine: 'Zahlst du noch',
    howMuch: (amount) => `So kommt ${chf(amount)} zustande`, ofShared: 'Was für euch beide war, nach dem Aufteilen', ofOnly: 'Was nur für die andere Person war', ofSettled: 'Schon zurückbezahlt',
    paid: 'Was ihr für beide bezahlt habt', you: 'Du', joint: 'Gemeinschaftskonto', none: (day) => `Noch nichts zu zählen. Was ihr ab dem ${day} für beide bezahlt, erscheint hier.`,
    notIn: 'Private Buchungen zählen nicht mit, und auch nicht, was jemand nur für sich bezahlt. Das Gemeinschaftskonto gilt als von beiden bezahlt und ändert zwischen euch nichts.',
    settled: 'Bisher ausgeglichen', paidYou: (name, amount) => `${name} hat dir ${chfExact(amount)} bezahlt`, youPaid: (name, amount) => `Du hast ${name} ${chfExact(amount)} bezahlt`,
    removeFrom: (day, amount) => `Ausgleich von ${chfExact(amount)} vom ${day} entfernen`, removed: 'Entfernt.', noted: 'Notiert.',
    how: 'So teilt ihr', half: (day) => `Je zur Hälfte, ab dem ${day}.`, bySalary: (day, mine, name, theirs) => `Nach Lohn ab dem ${day}: du ${mine} %, ${name} ${theirs} %.`,
    since: (day) => `Gezählt wird seit dem ${day}.`, change: 'Ändern', changeHow: 'Aufteilung ändern',
    own: 'Jede Person zahlt selbst', ownNone: 'Nichts. Alles, was ihr ausgebt, zählt mit.', ownChange: 'Ändern, was jede Person selbst zahlt',
    ownLead: 'Was du ankreuzt, wird nicht geteilt: Jede Person zahlt ihres selbst. Das gilt für alle Tage, auch für vergangene.',
    ownFold: (n) => `Jede Person zahlt selbst: ${n === 0 ? 'nichts' : count(n, 'Kategorie', 'Kategorien')}`,
    first: 'Wie wollt ihr teilen?', both: 'Ihr seht und ändert es beide.', way: 'Wie', halfName: 'Je zur Hälfte', halfNote: 'Jede Person trägt die Hälfte.',
    salaryName: 'Nach Lohn', salaryNote: (mine, name, theirs) => `Du ${mine} %, ${name} ${theirs} %, nach den Löhnen unter Plan.`,
    salaryMissing: 'Dafür braucht es unter Plan beide Löhne.', toAhead: 'Löhne eingeben',
    from: 'Ab welchem Tag', fromFirst: 'Was vor diesem Tag bezahlt wurde, zählt nicht.', fromLater: 'Was vor diesem Tag bezahlt wurde, bleibt so gezählt, wie es ist.',
    raise: (old, now, day) => old === null ? `Mit «Speichern» ist dein Anteil ab dem ${day} ${now} %.` : `Mit «Speichern» ändert sich dein Anteil ab dem ${day} von ${old} % auf ${now} %.`,
    again: (day) => `Ab dem ${day} wird alles neu auf diese Art gezählt.`, badDay: 'Wähl einen Tag bis heute.', saved: 'Gespeichert.',
    changedMeanwhile: (isEven) => `Was zwischen euch offen ist, hat sich geändert, seit dieses Fenster offen ist. ${isEven ? 'Jetzt ist alles ausgeglichen.' : 'Das ist der neue Betrag.'}`,
    settleLead: 'Wenn das Geld übergeben ist, halte es hier fest. Die App bezahlt nichts.',
    amountFrom: (name) => `Was ${name} dir bezahlt hat`, amountTo: (name) => `Was du ${name} bezahlt hast`, day: 'An welchem Tag',
    badAmount: 'Gib einen Betrag ein, zum Beispiel 240.', badSettled: (day) => `Wähl einen Tag vom ${day} bis heute.`,
    stop: 'Kosten nicht mehr teilen', stopAsk: 'Kosten nicht mehr teilen?', stopBody: 'Für euch beide wird gelöscht, wie ihr teilt, was jede Person selbst zahlt und was ausgeglichen wurde. Eure Buchungen bleiben, und auch, für wen sie waren.',
    stopIt: 'Nicht mehr teilen', stopped: 'Die Kosten werden nicht mehr geteilt.',
    whoFor: 'Für wen ist es?', forBoth: 'Für beide', onlyMe: 'Nur für mich', onlyThem: (name) => `Nur für ${name}`,
  },

  row: {
    category: 'Kategorie', split: 'Diese Buchung aufteilen', splitEdit: 'Aufteilung ändern', privacy: 'Wer es sieht',
    bankText: 'Von der Bank', account: 'Konto', date: 'Datum',
    all: (n, name) => `Alle ${n} von ${name}`, onlyRowChanged: 'Nur diese Buchung ist geändert.',
    onlyThis: 'Nur diese', always: (name) => `Immer für ${name}`,
    ask: (name, category) => `${name} kommt zu ${category}. Nur diese Buchung oder jedes Mal?`,
    affected: (n) => (n === 0 ? 'Frühere Buchungen ändern sich nicht. Neue ordnen sich von selbst ein.' : `${count(n, 'frühere Buchung ändert', 'frühere Buchungen ändern')} sich auch. Neue ordnen sich von selbst ein.`),
    amounts: 'Nur bei ähnlichen Beträgen', amountsHint: (from, to) => `${chf(from)} bis ${chf(to)}`,
    changed: (n, category) => (n === 1 ? `Zu ${category} verschoben.` : `${n} Buchungen zu ${category} verschoben.`),
    notCardBill: 'Das ist keine Kartenrechnung', paysCard: 'Damit bezahle ich eine Kreditkarte', paysCardDone: 'Als Kartenrechnung markiert. Nur du siehst sie jetzt.',
    markTransfer: 'Das ist ein Übertrag', notTransfer: 'Das ist kein Übertrag',
    transferNote: 'Geld zwischen euren eigenen Konten. Es zählt weder als Einkommen noch als Ausgabe.',
    cardNote: 'Diese Rechnung bezahlt Einkäufe, die schon einzeln aufgeführt sind. Darum zählt sie nicht nochmals.',
    missingCardNote: 'Die Karte zu dieser Rechnung wurde nie importiert. Bis dahin zählt die Rechnung als Ausgabe.',
    shared: 'Das ist auf einem gemeinsamen Konto, also seht ihr es beide.',
    theirs: (name) => `Nur ${name} kann ändern, wer diese Buchung sieht.`,
    marked: 'Als Übertrag markiert.', unmarked: 'Wieder eine gewöhnliche Buchung.',
  },
  privacy: {
    level: { SHARED: 'Geteilt', TOTAL_ONLY: 'Nur Total', HIDDEN: 'Verborgen' },
    explain: (level: Visibility, partner) =>
      level === 'SHARED' ? `${partner} sieht alles.` : level === 'TOTAL_ONLY' ? `${partner} sieht nach dem Rückblick ein privates Total für den Monat.` : `${partner} sieht nichts.`,
    done: (level, partner) => (level === 'SHARED' ? `${partner} sieht das wieder.` : level === 'TOTAL_ONLY' ? 'Nur der Betrag zählt zu deinem privaten Total.' : `Für ${partner} verborgen.`),
    mark: { TOTAL_ONLY: 'Nur Total', HIDDEN: 'Verborgen, nur du siehst das' },
  },
  split: {
    title: (name) => `${name} aufteilen`, part: (n) => `Teil ${n}`, amount: 'Betrag', category: 'Kategorie',
    rest: 'Der Rest', restHint: 'Der Rest nimmt, was übrig bleibt. So geht es immer auf.', add: 'Teil hinzufügen', removePart: (n) => `Teil ${n} entfernen`,
    tooMuch: (over) => `Das sind ${chfExact(over)} zu viel. Verkleinere einen Teil.`, pick: 'Kategorie wählen', save: 'Aufteilung speichern', saved: 'Aufteilung gespeichert.',
    of: (total) => `von ${chfExact(total)}`, unreadable: 'Gib einen Betrag ein, zum Beispiel 12.50.',
  },

  import: {
    title: 'Import', lead: 'Exportiere eine Datei bei deiner Bank und zieh sie irgendwo auf diese Seite.', leadTouch: 'Exportiere eine Datei bei deiner Bank und wähle sie hier aus.',
    formats: 'camt.053 (XML) oder CSV, je bis 10 MB. Dateien werden gelesen, nie aufbewahrt.',
    choose: 'Dateien wählen', another: 'Weitere Datei', drop: 'Lass los. Der Rest passiert hier.', reading: 'Deine Dateien werden gelesen',
    fileReady: (n, fresh) => (fresh === 0 ? (n === 1 ? 'Die Buchung ist schon da.' : `Alle ${n} Buchungen sind schon da.`) : fresh === n ? `${rows(n)}, alles neu.` : `${rows(n)}, davon ${fresh} neu.`),
    period: (from, to) => `${from.slice(0, 4) === to.slice(0, 4) ? day(from) : dayYear(from)} bis ${dayYear(to)}`,
    skipped: (n) => `${count(n, 'Zeile', 'Zeilen')} ausgelassen: noch nicht verbucht oder ohne Datum und Betrag.`,
    foreign: (n) => `${rows(n)} in einer anderen Währung ausgelassen. Hier gibt es keinen Kurs, um sie mitzuzählen.`,
    seen: 'Genau diese Datei hast du schon importiert.',
    whichAccount: 'Von welchem Konto ist das?', newAccount: 'Ein neues Konto', accountName: 'Name', accountKind: 'Art', accountOwner: 'Wem gehört es?',
    chooseKind: 'Wähl etwas aus.',
    kinds: { BANK: 'Bankkonto', CARD: 'Kreditkarte', SAVINGS: 'Sparkonto' }, owners: { me: 'Nur mir', both: 'Uns beiden' }, createAccount: 'Konto hinzufügen',
    accountExists: 'Dieses Konto konnte nicht hinzugefügt werden. Prüfe den Namen und versuche es nochmals.',
    removeFile: (name) => `${name} weglassen`,
    problems: {
      'unsafe-xml': 'Diese Datei enthält Anweisungen, die kein Kontoauszug braucht. Sie wurde darum nicht geöffnet. Lade sie nochmals bei deiner Bank herunter.',
      'broken-xml': 'Diese Datei ist beschädigt. Lade sie nochmals bei deiner Bank herunter.',
      'not-camt053': 'Das ist XML, aber kein Auszug im Format camt.053. Suche in den Exportoptionen deiner Bank nach «camt.053».',
      'no-rows': 'Es wurden keine Buchungen gefunden. Prüfe die Spalten oder exportiere einen längeren Zeitraum.',
      'too-large': 'Diese Datei ist grösser als 10 MB. Exportiere einen kürzeren Zeitraum.',
      'unknown-format': 'Das ist weder camt.053 noch CSV. Wähle eines dieser Formate beim Export deiner Bank.',
      'iban-mismatch': 'Dieser Auszug gehört zu einem anderen Konto. Wähle das richtige oder füge es hinzu.',
    },
    preview: 'Was passieren wird',
    counts: {
      fresh: ['neue Buchung', 'neue Buchungen'], known: ['schon da, bleibt wie sie ist', 'schon da, bleiben wie sie sind'],
      transfers: ['Übertrag oder Kartenrechnung', 'Überträge und Kartenrechnungen'], sorted: ['für dich eingeordnet', 'für dich eingeordnet'], review: ['braucht einen kurzen Blick', 'brauchen einen kurzen Blick'],
    },
    button: (n) => `${rows(n)} importieren`, nothing: 'In diesen Dateien ist nichts Neues.', nothingAction: 'Zurück zu deinem Monat',
    waiting: 'Beantworte zuerst die Frage oben.',
    done: (n) => `${rows(n)} importiert.`, doneSorted: (sorted, transfers) => `${sorted} von selbst eingeordnet${transfers ? `, ${count(transfers, 'Übertrag', 'Überträge')} gefunden` : ''}.`,
    toReview: (n) => `${rows(n)} prüfen`, allSorted: 'Alles ist eingeordnet.', toMonth: (month) => `${monthName(month)} ansehen`, undo: 'Diesen Import rückgängig machen', undone: 'Import rückgängig gemacht. Alles ist wie vorher.',
    history: 'Frühere Importe', historyRow: (fresh, account) => (fresh ? `${rows(fresh)} in ${account}` : `Nichts Neues für ${account}`), wasUndone: 'Rückgängig gemacht',
    undoOne: (name) => `Import von ${name} rückgängig machen`,
    confirmTitle: 'Diesen Import rückgängig machen?', confirmBody: (n) => `${n === 1 ? '1 Buchung verschwindet' : `${n} Buchungen verschwinden`}, samt allem, was du daran eingeordnet und aufgeteilt hast. Wenn eine spätere Datei die gleichen Buchungen enthielt, importiere sie nochmals, um sie zurückzuholen.`, confirm: 'Import rückgängig machen',
  },
  mapping: {
    purchases: 'Sind das Einkäufe?', purchasesLead: 'Fast alle Beträge in dieser Datei sind als Eingang angegeben.', purchasesYes: 'Ja, das habe ich bezahlt', purchasesNo: 'Nein, das habe ich erhalten', paid: 'bezahlt', received: 'erhalten',
    title: 'Sieht das richtig aus?', lead: 'Das sind die ersten Buchungen in deiner Datei. Du prüfst das nur einmal pro Konto.',
    titleOpen: 'Diese Datei braucht etwas Hilfe', leadOpen: 'Beantworte unten, was fehlt. Das machst du nur einmal pro Konto.',
    fix: 'Etwas stimmt nicht', leftOut: 'Alle anderen Spalten der Datei werden weggelassen. Mehr braucht es nicht.',
    date: 'Welches Datum zählt?', dateHint: 'Das Buchungsdatum, falls es mehrere gibt.',
    name: 'Wo steht das Geschäft oder die Person?', nameHint: 'Nach diesem Namen werden Buchungen eingeordnet.',
    details: 'Was willst du sonst noch behalten?', detailsHint: 'Du kannst es später lesen und durchsuchen. Am Namen ändert es nie etwas.',
    money: 'Wie zeigt die Datei Beträge?', oneColumn: 'Eine Spalte', twoColumns: 'Ausgang und Eingang getrennt', amount: 'Betrag', out: 'Geld raus', in: 'Geld rein',
    choose: 'Bitte wählen', absent: 'Nicht in dieser Datei', example: (name, example) => (example ? `${name}: ${example}` : `${name} (leer)`),
    more: 'Dateieinstellungen', currency: 'Währung', reference: 'Bankreferenz', referenceHint: 'Hilft, Buchungen zu erkennen, die schon da sind.',
    column: (name, n) => name || `Spalte ${n}`,
    delimiter: 'Getrennt durch', delimiters: { ';': 'Strichpunkt', ',': 'Komma', '\t': 'Tabulator', '|': 'Senkrechter Strich' },
    encoding: 'Zeichen', encodings: { 'utf-8': 'Modern (UTF-8)', 'windows-1252': 'Älter (Windows)' }, dateFormat: 'So sehen die Daten aus', headerRow: 'Spaltennamen stehen auf Zeile',
    inverted: 'Einkäufe sind in dieser Datei positiv', use: 'Ja, das stimmt', useOpen: 'Mit diesen Buchungen weiter', change: 'Spalten prüfen',
    missing: { date: 'Das Datum fehlt noch.', text: 'Das Geschäft oder die Person fehlt noch.', amount: 'Der Betrag fehlt noch.' },
    good: (good, all) => (good === all ? `Alle ${all} Buchungen sind lesbar.` : `${good} von ${all} Zeilen sind Buchungen. Die anderen werden weggelassen, zum Beispiel Totale.`), none: 'Noch ist keine Buchung lesbar. Prüfe das Datum und den Betrag.',
  },

  review: {
    title: 'Prüfen', left: (n) => `noch ${n}`, group: (n, total) => `${rows(n)}, ${chfExact(total)}`,
    question: 'Was war das?', accept: (category) => `${category} übernehmen`, pick: 'Kategorie wählen', otherLabel: 'Alle Kategorien', more: 'Genauer', parts: 'Genauer, wenn du magst',
    always: (name) => `Für ${name} merken`, alwaysHint: (past) => (past ? `Ändert auch ${count(past, 'frühere Buchung', 'frühere Buchungen')}.` : 'Nächstes Mal ordnet es sich von selbst ein.'),
    apartHint: 'Ist eine davon etwas anderes? Wähl sie aus.', apart: (n) => `${rows(n)} mit eigener Kategorie.`, acceptApart: 'Übernehmen', onlyRow: (date, amount) => `Nur für ${day(date)}, ${chfExact(amount)}`, withOthers: 'Gleich wie die anderen',
    split: 'Aufteilen', privacy: 'Privatsphäre', transfer: 'Es ist ein Übertrag', undo: 'Rückgängig', help: 'Tasten', skip: 'Später', actions: 'Mehr für diese Gruppe',
    progress: (done, total) => `${done} von ${total} Buchungen erledigt`,
    transferQuestion: 'Welche ist die andere Hälfte?', transferLead: (amount) => `${chfExact(amount)} gingen von einem Konto weg und kamen auf einem anderen an. Zwei Eingänge passen.`, noneOfThese: 'Keine davon',
    checking: 'Speichern und ein letzter Blick.', endTitle: 'Alles eingeordnet.', endBody: (n, seconds) => `${rows(n)} in ${seconds < 90 ? count(Math.max(1, seconds), 'Sekunde', 'Sekunden') : count(Math.round(seconds / 60), 'Minute', 'Minuten')}.`,
    endRules: (n) => (n ? `${count(n, 'Geschäft ordnet', 'Geschäfte ordnen')} sich ab jetzt von selbst ein.` : ''), endMonth: (month) => `${monthName(month)} ansehen`,
    skippedTitle: (n) => `${rows(n)} für später.`, again: 'Jetzt ansehen',
    empty: { title: 'Nichts zu prüfen.', body: 'Jede Buchung hat ihren Platz. Neue erscheinen hier nach einem Import.', first: 'Importiere deine erste Datei. Was die App nicht einordnen kann, erscheint hier.' },
    keysTitle: 'Tasten', keys: [['1 – 6', 'Kategorie wählen'], ['Enter', 'Übernehmen'], ['C', 'Alle Kategorien, mit Suche'], ['↑ ↓', 'Zwischen Kategorien wechseln'], ['← →', 'Vorherige oder später'], ['A', 'Für dieses Geschäft merken oder nicht'], ['S', 'Aufteilen'], ['P', 'Privatsphäre'], ['T', 'Etikett hinzufügen'], ['U', 'Rückgängig'], ['?', 'Diese Liste']],
  },

  bills: {
    title: 'Rechnungen und Verträge',
    reserve: 'Legt zurück',
    reserveBody: (start) => (start > 0 ? `im Monat, und startet mit ${chf(start)} im Topf.` : 'im Monat.'),
    reserveWhy: 'Dann ist jede unregelmässige Rechnung der nächsten 12 Monate gedeckt, wenn sie kommt.',
    noReserve: 'Keine unregelmässigen Rechnungen in Sicht', noReserveBody: 'Sobald ihr unten jährliche, halbjährliche oder vierteljährliche Rechnungen bestätigt, seht ihr hier, was ihr zurücklegen könnt.',
    timeline: 'Wann unregelmässige Rechnungen kommen', timelineText: (items) => items.map((i) => `${i.name}, ${chf(i.amount)}, ${dayYear(i.date)}`).join('. ') + '.',
    found: 'Sind das regelmässige Rechnungen?', foundLead: 'Es sieht so aus. Nichts zählt, bis du es sagst.', yes: 'Ja, das stimmt', no: 'Nein', confirmed: (n) => `${n} ist auf der Liste.`, dismissed: (n) => `${n} kommt nicht mehr vor.`,
    subscriptions: 'Abos', subscriptionsTotal: (yearly) => `${chf(yearly)} im Jahr`, regular: 'Andere regelmässige Rechnungen',
    aYear: 'im Jahr', each: (amount, i) => `${chfExact(amount)} ${PER[i]}`, about: (amount, i) => `etwa ${chf(amount)} ${PER[i]}`,
    increase: (from, to, date) => `Im ${monthName(date)} von ${chfExact(from)} auf ${chfExact(to)} gestiegen`,
    ended: (date) => `Vielleicht beendet. Zuletzt gesehen am ${day(date)}`, next: (date) => `Nächste\u00a0${day(date)}`,
    worth: 'Noch das Geld wert?', answers: ['Nein', 'Geht so', 'Ja'], worthMine: (a) => `Du sagst ${a.toLowerCase()}`, worthBoth: (a, partner, b) => (a === b ? `Ihr sagt beide ${a.toLowerCase()}` : `Du sagst ${a.toLowerCase()}, ${partner} sagt ${b.toLowerCase()}`), changeAnswer: 'Ändern',
    notABill: 'Keine Rechnung', tidy: 'Etwas hier ist keine Rechnung', tidyDone: 'Fertig',
    contracts: 'Verträge', addContract: 'Vertrag hinzufügen', noContracts: 'Füge einen Vertrag hinzu, und du hörst 60, 30 und 7 Tage vorher von seiner Frist.',
    cancelBy: (by, end) => `Bis ${day(by)} kündigen, dann endet er im ${monthName(end)}`, renews: 'Endet oder verlängert sich am', daysLeft: (n) => (n === 0 ? 'Letzter Tag' : `Noch ${count(n, 'Tag', 'Tage')}`),
    tooLate: (end) => `Die Frist ist vorbei. Er läuft nach dem ${dayYear(end)} weiter`, waiting: (d) => (d ? `Gekündigt. Abgeschlossen, wenn um den ${day(d)} nichts mehr belastet wird` : 'Gekündigt. Verknüpfe ihn mit einer Rechnung, um zu sehen, wann die Zahlungen aufhören'), charged: (d) => `Gekündigt, aber am ${day(d)} nochmals belastet`, over: 'Gekündigt, und die Zahlungen haben aufgehört',
    letter: 'Brief schreiben',
    letterDialog: {
      title: (name) => `${name} kündigen`, lead: (by) => `Schick ihn eingeschrieben, spätestens am ${dayYear(by)}.`, language: 'Sprache', text: 'Brief', hint: 'Ergänze, was in Klammern steht. Hier wird nichts gespeichert.',
      copy: 'Kopieren', copied: 'Kopiert.', copyFailed: 'Der Browser hat das Kopieren nicht erlaubt. Markiere den Text und kopiere ihn selbst.', print: 'Drucken', sent: 'Ich habe ihn abgeschickt',
    },
    markCancelled: 'Ich habe gekündigt', unmark: 'Doch nicht gekündigt', edit: 'Bearbeiten', editTitle: 'Vertrag bearbeiten', name: 'Was ist es?', notice: 'Kündigungsfrist', noticeUnit: 'Tage oder Monate', days: 'Tage', months: 'Monate', linked: 'Bezahlt mit', notLinked: 'Keine Rechnung', delivery: 'Sieben Tage für den Brief sind schon eingerechnet.', removed: 'Vertrag entfernt.', saved: 'Vertrag gespeichert.', deadlinePreview: (by) => `Bis ${dayYear(by)} kündigen.`,
    empty: { title: 'Noch keine regelmässigen Rechnungen', body: 'Nach drei Monaten Daten erscheinen hier von selbst die Rechnungen, die wiederkommen. Dann seht ihr, was ihr für die grossen zurücklegen könnt.' },
  },

  savings: {
    title: 'Sparen', measured: 'Bisher gemessen gespart', nothing: 'Noch nichts gemessen', nothingBody: 'Probiert drei Monate lang eine Änderung aus. Danach seht ihr hier, was wirklich geblieben ist.', body: (n) => `mit ${count(n, 'Versuch, der', 'Versuchen, die')} geklappt ${n === 1 ? 'hat' : 'haben'}. Was anderswo mehr gekostet hat, ist abgezogen.`,
    running: (done) => (done === 0 ? 'Gerade begonnen' : `${done} von 3 Monaten geschafft`), since: (from) => `seit ${monthYear(from)}`, period: (from, to) => (from === to ? monthYear(from) : `${monthName(from)} bis ${monthYear(to)}`),
    baseline: (amount) => `üblich ${bare(amount)}`, gross: (c) => `Weniger ausgegeben für ${c}`, moreSpent: (c) => `Mehr ausgegeben für ${c}`, shifted: (c) => `Verschoben zu ${c}`, net: 'Wirklich gespart', netSoFar: 'Bisher gespart', netFailed: 'Am Ende geblieben',
    verdict: (outcome, gross, shifted, top, below) => {
      if (outcome === 'proven') return `Es hat geklappt. ${below === 3 ? 'Alle drei Monate' : 'Zwei von drei Monaten'} blieben unter dem Üblichen.`
      if (outcome === 'not-proven') return shifted > 0 && top && shifted * 2 > gross ? `Das hat nicht gehalten. ${top} hat ${shifted >= gross ? 'alles' : 'das meiste'} davon geschluckt.` : 'Das hat nicht gehalten. Gut zu wissen.'
      return ''
    },
    watched: (names) => (names.length ? `Auch im Blick: ${list(names)}, falls das Geld nur dorthin wandert.` : 'Keine andere Kategorie wird beobachtet.'),
    chartText: (points, baseline) => `${baseline === null ? '' : `Üblich: ${chf(baseline)}. `}${points.map((p) => `${monthYear(p.month)}: ${chf(p.actual)}`).join('. ')}.`,
    unusual: (month) => `${monthName(month)} war ungewöhnlich, weglassen`, stop: 'Beenden', stopped: 'Vorzeitig beendet', tooEarly: 'Vor dem Start gibt es zu wenige Monate zum Vergleichen.', monthsMenu: 'Einen Monat weglassen',
    ideas: 'Ideen', noIdeas: 'Gerade keine Ideen. Das ist ein gutes Zeichen.', ideasLater: 'Ideen entstehen aus euren eigenen Buchungen, sobald es drei ganze Monate gibt.', tryIt: 'Ausprobieren', notForUs: 'Nichts für uns', declined: 'Für sechs Monate weg.', yearly: (amount) => `${chf(amount)} im Jahr`,
    suggestion: (s: Suggestion) => {
      switch (s.type) {
        case 'unloved-subscription': return { title: `${s.merchantName} aufgeben`, reason: `Ihr sagt beide, dass es ${chfExact(s.perPayment)} ${PER[s.interval]} nicht wert ist.` }
        case 'price-increase': return { title: `Überlegt, ob ${s.merchantName} es noch wert ist`, reason: `Im ${monthName(s.date)} ist es von ${chfExact(s.from)} auf ${chfExact(s.to)} gestiegen.` }
        case 'category-up': return { title: `${s.categoryName} wieder wie üblich`, reason: `${chf(s.actual)} im ${monthName(s.month)}, üblich sind ${chf(s.usual)}. Das ist der Unterschied, wenn jeder Monat so wäre.` }
        case 'small-purchases': return { title: `${s.merchantName} öfter auslassen`, reason: `Etwa ${s.perMonth} Besuche im Monat zu ${chfExact(s.average)}, und niemand von euch fand sie das Geld wert.` }
      }
    },
    startTitle: 'Drei Monate lang ausprobieren', what: 'Was macht ihr anders?', where: 'Welche Kategorie soll kleiner werden?', watch: 'Wohin könnte das Geld stattdessen gehen?', watchHint: 'Wenn diese steigen, wird es vom Gesparten abgezogen.', start: (month) => `Im ${monthName(month)} beginnen`, started: 'Begonnen. Das erste Ergebnis seht ihr nach einem ganzen Monat.', own: 'Etwas Eigenes ausprobieren',
    past: 'Was ihr ausprobiert habt', measureNote: 'Verglichen mit eurem üblichen Monat: der Mitte der sechs Monate davor.', goals: 'Spart ihr auf etwas? Zu den Sparzielen', watchMore: 'Weitere hinzufügen',
  },

  checkIn: {
    title: (month) => `Rückblick ${monthName(month)}`, leave: 'Später weiter', steps: { import: 'Import', review: 'Prüfen', rate: 'Bewerten', results: 'Ergebnis', goal: 'Ziel', done: 'Fertig' }, stepOf: (n, name) => `Schritt ${n} von 5: ${name}`,
    importTitle: (month) => `Ist der ganze ${monthName(month)} da?`, through: (d) => (d ? `bis ${day(d)}` : 'noch nichts'), complete: 'Vollständig', incomplete: 'Einige Tage fehlen', addFiles: 'Dateien hinzufügen', importDone: 'Alles ist da', importAnyway: 'Ohne sie weiter',
    reviewTitle: (n) => (n ? `${rows(n)} ${n === 1 ? 'braucht' : 'brauchen'} einen kurzen Blick` : 'Alles ist eingeordnet'), reviewStart: 'Jetzt einordnen', reviewWhy: 'Dann stimmen die Zahlen des Monats.', reviewNothing: 'Hier gibt es nichts zu tun.', reviewLater: 'Später', next: 'Weiter',
    rateTitle: 'War es das wert?', rateOf: (n, total) => `${n} von ${total}`, answers: [['Ja', 'Ich würde es wieder kaufen'], ['Geht so', 'Es war in Ordnung'], ['Nein', 'Es wäre auch ohne gegangen']], rateSecret: (partner) => `${partner} sieht deine Antworten erst, wenn die gleichen Einkäufe bewertet sind.`, rateFinish: 'Bewerten abschliessen', rateFinishBody: 'Du kannst noch zurück und eine Antwort ändern. Danach gelten sie.', rateDone: 'Das war der letzte.', rateNone: 'Diesen Monat gibt es nichts zu bewerten.',
    waitingTitle: (partner) => `Jetzt ist ${partner} dran.`, waitingBody: (partner, started) => (started ? `${partner} hat begonnen. Sobald ihr beide fertig seid, öffnet sich hier das Ergebnis.` : `Sobald ${partner} auch bewertet hat, öffnet sich hier das Ergebnis. Bis dahin bleiben deine Antworten bei dir.`), waitingAction: 'Zurück zu deinem Monat', waitingCheck: 'Nochmals nachsehen', resultsKept: (kept, month) => (kept >= 0 ? `Im ${monthName(month)} blieben euch ${chf(kept)}.` : `Im ${monthName(month)} fehlten euch ${abs(kept)}.`),
    agreeYes: 'Für beide das Geld wert', agreeNo: 'Für niemanden das Geld wert', agreeMeh: 'Für beide in Ordnung', differ: (names) => `${list(names)} seht ihr verschieden.`, talk: 'Ein Gespräch wert', answer: ['Nein', 'Geht so', 'Ja'], you: 'Du', agreement: (same, all) => `Bei ${same} von ${all} seid ihr euch einig.`,
    verdict: { cut: 'Euch beiden bedeutet es wenig. Hier könnt ihr gut kürzen.', keep: 'Ihr mögt es beide. Lasst es so.', talk: 'Ihr seht es verschieden.' }, verdictsTitle: 'Über alle eure Rückblicke',
    toGoal: 'Ein Ziel wählen', seeResults: 'Ergebnis nochmals ansehen', goalTitle: 'Eine Sache für nächsten Monat', goalLead: 'Wählt eine. Mehr als eine klappt selten.', goalOwn: 'Etwas Eigenes', goalAgain: 'Das vom letzten Monat behalten', goalOwnHint: 'Zum Beispiel: am Sonntag kochen', goalSave: 'Das ist unser Ziel', goalSaved: (partner, mine) => (mine ? 'Dein Ziel' : `${partner} hat dieses Ziel gewählt`), goalKeep: 'Gut, das machen wir', goalChange: 'Ein anderes wählen', goalNone: 'Ohne Ziel abschliessen',
    doneTitle: (month) => `Der ${monthName(month)} ist geschafft.`, doneBody: (goal) => (goal ? `Euer Ziel: ${goal}.` : 'Bis nächsten Monat.'), doneAction: 'Zurück zu deinem Monat',
  },

  ahead: {
    tab: 'Prognose', title: 'Die nächsten 12 Monate', lead: 'Was hereinkommt, was hinausgeht und was wächst, wenn es so weitergeht.', form: 'Was ihr wisst', result: 'Was zu erwarten ist', details: 'Im Detail',
    salary: (name) => `Nettolohn, ${name}`, payments: (name) => `Auszahlungen im Jahr, ${name}`, use: (amount, from) => `${chf(amount)} von ${from} übernehmen`,
    other: 'Weiteres Einkommen im Monat', otherHint: 'Kinderzulagen, Mieteinnahmen, ein Nebenjob.', spending: 'Ein üblicher Monat kostet',
    spendingUsual: (amount, months) => `Leer zählt wie üblich: ${chf(amount)}, ${months === 1 ? 'wie euer letzter Monat' : `der mittlere eurer letzten ${months} Monate`}, ohne jährliche Rechnungen.`,
    spendingNeeded: 'Eine ungefähre Zahl genügt. Nach dem ersten Import kennt die App sie.',
    balance: 'Heute auf euren Konten', balanceHint: 'Alle Konten zusammen, wenn ihr mögt mit Anlagen.', balanceDate: (d) => `Stand ${dayYear(d)}. Gebt es ab und zu neu ein.`,
    shared: 'Ihr seht und ändert diese Zahlen beide.', saved: 'Für euch beide gespeichert.', unreadable: 'Gib einen Betrag ein, zum Beispiel 5400.',
    keep: 'In einem Jahr bleiben euch', lose: 'In einem Jahr fehlen euch', have: 'In einem Jahr habt ihr',
    more: (kept) => (kept === 0 ? 'gleich viel wie heute.' : `${abs(kept)} ${kept > 0 ? 'mehr' : 'weniger'} als heute.`),
    fromImports: 'Mit dem üblichen Einkommen aus euren Importen. Gebt eure Löhne ein, damit es genau wird, auch mit 13. Monatslohn.', missing: (name) => `Für ${name} ist nichts eingegeben und zählt darum kein Einkommen.`,
    chart: 'Was am Ende jedes Monats auf euren Konten ist', chartKept: 'Was euch bis Ende jedes Monats geblieben ist',
    chartText: (months) => `${months.map((m) => `${monthYear(m.month)}: ${chf(m.balance)}`).join('. ')}.`,
    year: 'Das ganze Jahr', comesIn: 'Kommt herein', goesOut: 'Geht hinaus', leftOver: 'Bleibt übrig', goesOn: 'Wenn es so weitergeht', inYears: (n) => (n === 1 ? 'In 1 Jahr' : `In ${n} Jahren`),
    noGuess: 'Ohne Zinsen, ohne Gewinne aus Anlagen und ohne steigende Preise. Das wäre geraten.',
    months: 'Monat für Monat', month: 'Monat', in: 'Ein', out: 'Aus', left: 'Bleibt', bare,
    billsNote: 'Jährliche Rechnungen stehen in ihrem Monat, sobald ihr sie bestätigt habt.', billsLink: 'Zu den Rechnungen',
    empty: 'Gebt einen Lohn ein und was ein üblicher Monat kostet.', emptySalary: 'Gebt einen Lohn ein.', emptyBody: 'Dann seht ihr hier, was die nächsten 12 Monate bringen. Nach eurem ersten Import ergänzt die App, was üblich ist.',
  },

  goals: {
    tab: 'Ziele', title: 'Sparziele', lead: 'Wofür ihr Geld zur Seite legen wollt, und ob es aufgeht.',
    add: 'Sparziel hinzufügen', change: 'Sparziel ändern', both: 'Ihr seht und ändert es beide.',
    name: 'Wofür ist es?', amount: 'Wie viel es kostet', putAside: 'Schon zur Seite gelegt', putAsideHint: 'Leer zählt als nichts.', unreadable: 'Gib einen Betrag ein, zum Beispiel 3000.', tooSmall: 'Gib mehr als 0 ein.', negative: 'Gib 0 oder mehr ein.', tooLarge: (most) => `Gib höchstens ${chf(most)} ein.`,
    by: 'Bis Ende', month: 'Monat', year: 'Jahr',
    of: (putAside, amount) => `${chf(putAside)} von ${chf(amount)}`, until: (month) => `bis Ende ${monthYear(month)}`,
    reached: 'Alles ist zur Seite gelegt.', past: (missing) => `Es fehlen noch ${chf(missing)}, und es bleibt kein ganzer Monat mehr.`,
    perMonth: (amount) => `Legt ${chf(amount)} im Monat zur Seite.`, enough: (amount) => `Das geht auf: Legt ${chf(amount)} im Monat zur Seite.`,
    later: (amount, month) => `Nicht rechtzeitig: Es braucht ${chf(amount)} im Monat, und was übrig bleibt, reicht erst Ende ${monthYear(month)} aus.`,
    never: (amount) => `Nicht in Sicht: Es braucht ${chf(amount)} im Monat, und was übrig bleibt, reicht auch in zehn Jahren nicht.`,
    measured: (from) => `Es zählt, was laut Prognose ab ${monthYear(from)} übrig bleibt. Was heute auf euren Konten liegt, zählt nicht.`,
    order: 'Ziele mit einem früheren Monat kommen zuerst.', noForecast: 'Damit ihr seht, ob es aufgeht, gebt an, was ihr verdient und ausgebt.', toForecast: 'Zur Prognose',
    empty: 'Noch nichts, wofür ihr spart.', emptyBody: 'Fügt ein Sparziel hinzu und seht, was ihr jeden Monat zur Seite legen müsst.',
    added: 'Sparziel hinzugefügt.', saved: 'Sparziel gespeichert.', deleted: 'Sparziel gelöscht.', inMonth: (name) => `Sparziel: ${name}`,
  },

  whatIf: {
    title: 'Was wäre wenn', lead: 'Aufgrund eurer letzten 12 Monate. Nichts hier verändert eure Daten.', changes: 'Was würde sich ändern?', result: 'Was es bedeuten würde',
    salary: 'Ein anderer Lohn', salaryNote: 'Gib den neuen Nettobetrag ein. 80\u00a0% arbeiten heisst nicht 80\u00a0% vom Nettolohn: Abzüge und Steuern ändern sich in Stufen. Frag bei der Lohnabteilung nach oder nimm einen Nettolohnrechner.', now: (amount) => `heute ${chf(amount)}`, asToday: (amount) => `Leer zählt wie heute: ${chf(amount)}`, unreadable: 'Gib einen Betrag ein, zum Beispiel 1250.50. Bis dahin zählt es wie heute.', newNet: 'Neuer Nettolohn im Monat', whichSalary: 'Wessen Lohn?', whichBill: 'Welche Rechnung?', slider: (c) => `Wie viel ${c}`,
    bill: 'Eine andere Rechnung', billPer: (i) => `Neuer Betrag ${PER[i]}`, category: 'Mehr oder weniger von etwas', percent: (n) => (n === 0 ? 'wie heute' : `${Math.abs(n)} % ${n < 0 ? 'weniger' : 'mehr'}`), about: (amount) => `etwa ${chf(amount)} im Monat`,
    monthly: 'Etwas jeden Monat', once: 'Etwas Einmaliges', label: 'Was ist es?', cost: 'Kostet', income: 'Bringt ein', direction: 'Richtung', amount: 'Betrag', sofar: 'Ein typischer Monat', inMonth: 'In welchem Monat?', add: 'Änderung hinzufügen', addWhat: 'Was für eine Änderung?', remove: (n) => `${n} entfernen`, balance: 'Heute auf euren Konten', balanceHint: 'Nur für den tiefsten Kontostand nötig.',
    typical: 'Ein typischer Monat', worst: 'Der knappste Monat', yearly: 'Das ganze Jahr', lowest: 'Tiefster Kontostand', today: 'Heute', scenario: 'Was wäre wenn',
    sentence: (before, after) => (before === after ? 'Füge eine Änderung hinzu, um zu sehen, was sie in einem typischen Monat ausmacht.' : `In einem typischen Monat blieben euch ${chf(after)} statt ${chf(before)}.`),
    sentenceHead: 'In einem typischen Monat bleiben euch', diff: (d) => (d === 0 ? 'gleich viel wie heute' : `${abs(d)} ${d > 0 ? 'mehr' : 'weniger'} als heute`), chartText: (months) => months.map((m) => `${monthYear(m.month)}: heute ${chf(m.before)}, was wäre wenn ${chf(m.after)}`).join('. ') + '.',
    save: 'Dieses Szenario speichern', saveAs: 'Name', saved: 'Szenario gespeichert.', open: 'Gespeicherte Szenarien', deleted: 'Szenario gelöscht.', untitled: 'Neues Szenario', update: 'Änderungen speichern',
    empty: { title: 'Noch zu früh zum Durchspielen', body: 'Importiere mindestens drei ganze Monate. Dann könnt ihr sie hier durchspielen.' },
  },

  picker: {
    title: 'Kategorie wählen', search: 'Kategorie suchen', hint: 'Suchen, zum Beispiel Benzin', results: 'Kategorien, die passen', found: (n) => `${n} gefunden`,
    noSpending: 'Keine Ausgabe', nothing: (typed) => `Es gibt keine Kategorie für «${typed}».`,
    addLead: 'Jetzt anlegen? Du kannst sie später unter Haushalt ändern.', addAlso: (typed) => `Nichts dabei? Lege «${typed}» als eigene Kategorie an.`,
    addFlexible: 'Als flexibel anlegen', addFixed: 'Als fest anlegen',
    hidden: (name) => `${name} ist ausgeblendet.`, showAgain: 'Wieder zeigen und nehmen',
    back: 'Zurück zu allen Kategorien', inGeneral: (name) => `${name}, allgemein`, everythingIn: (name) => `Alles in ${name}`,
    addTo: (name) => `Zu ${name} hinzufügen`, addAlsoTo: (typed, name) => `Nichts dabei? Füge «${typed}» zu ${name} hinzu.`,
  },

  categories: {
    title: 'Kategorien', lead: (partner) => `Du und ${partner} benutzt die gleichen, und ihr seht beide ihre Namen. Öffne eine, um sie umzubenennen, auszublenden oder zu unterteilen.`,
    invested: 'Angelegt', income: 'Einkommen', add: 'Kategorie hinzufügen', addIt: 'Hinzufügen', addPart: 'Unterkategorie hinzufügen', newIn: (name) => `Neu in ${name}`,
    about: {
      FLEXIBLE: 'Jeden Monat anders, und ihr entscheidet.', FIXED: 'Kommt von selbst wieder, wie Miete oder Versicherung.',
      INVESTED: 'Gehört noch euch, nur in anderer Form: ETF, Aktien, Säule 3a. Es ist keine Ausgabe.', INCOME: 'Geld, das hereinkommt.',
    },
    name: 'Name', kind: 'Was für Kosten sind es?', save: 'Speichern', saved: 'Gespeichert.', added: (name) => `${name} ist hinzugefügt.`,
    partHint: (name) => `Sie zählt zu ${name}. Du siehst sie, wenn du ${name} öffnest.`,
    hide: 'Ausblenden', show: 'Wieder zeigen', hidden: 'Ausgeblendet', wasHidden: (name) => `${name} ist ausgeblendet.`, shown: (name) => `${name} ist wieder da.`,
    hideHint: 'Sie wird nicht mehr angeboten, und neue Buchungen kommen nicht mehr hinein. Was darin ist, bleibt und zählt weiter.',
    partCount: (n) => count(n, 'Unterkategorie', 'Unterkategorien'), someOf: (n, all) => `${n} von ${all}`, edit: 'Umbenennen oder ausblenden', rename: 'Umbenennen',
    parts: 'Unterkategorien', rest: 'Ohne Unterkategorie', count: (n) => `${n} Kategorien, für euch beide die gleichen.`,
  },

  sortAgain: {
    line: (n) => `Die App kennt jetzt mehr Geschäfte. ${rows(n)} ${n === 1 ? 'passt' : 'passen'} anderswo besser hin.`,
    look: 'Zeigen, wohin', title: 'Wohin sie kommen',
    lead: (n, open) => `${open === 0 ? 'Die App selbst hat sie dort eingeordnet, wo sie jetzt sind.' : open === n ? `${n === 1 ? 'Sie hat' : 'Sie haben'} noch keine Kategorie.` : `${open} davon ${open === 1 ? 'hat' : 'haben'} noch keine Kategorie. Die übrigen hat die App selbst eingeordnet.`} Was jemand von euch gewählt hat, bleibt.`,
    rows, more: (n) => `${n} weitere Kategorien`,
    between: 'Das ändert auch, was zwischen euch gezählt wird.',
    leaves: (names) => `Buchungen verlassen ${list(names)}, wo ihr eine Limite oder ein laufendes Experiment habt.`,
    first: 'Einige Buchungen passen anderswo besser hin. Ordnet sie zuerst ein, dann lässt sich das messen.', toReview: 'Zum Prüfen',
    sort: 'Einordnen', later: 'Jetzt nicht', done: 'Die Buchungen sind eingeordnet.',
  },

  learned: {
    count: (n) => (n === 1 ? '1 Geschäft ordnet sich von selbst ein.' : `${n} Geschäfte ordnen sich von selbst ein.`),
    lead: 'Neue Buchungen dieser Geschäfte ordnen sich von selbst ein. Tippe auf eines, um das Ziel zu ändern.',
    search: 'Geschäft oder Kategorie suchen',
    none: (typed) => `Hier gibt es nichts zu «${typed}».`,
    rows: (n) => (n === 0 ? 'Hat noch nichts von selbst eingeordnet.' : `Hat ${count(n, 'Buchung', 'Buchungen')} von selbst eingeordnet.`),
    see: 'Buchungen ansehen',
    goes: 'Kommt zu',
    only: (range) => `Nur für Beträge: ${range}.`,
    moves: (n) => (n === 0 ? 'Neue Buchungen kommen ab jetzt dorthin.' : `${n === 1 ? 'Die eingeordnete Buchung wechselt' : `Die ${n} eingeordneten Buchungen wechseln`} auch. Was du selbst gewählt hast, bleibt.`),
    save: 'Speichern',
    saved: (shop, category) => `${shop} kommt jetzt zu ${category}.`,
    theirs: (partner) => `Das hat ${partner} festgelegt. Nur ${partner} kann es ändern.`,
  },

  household: {
    title: 'Haushalt', titleFor: (a, b) => `${a} und ${b}`, accounts: 'Konten', yours: 'deins', ours: 'euch beiden', through: (d) => (d ? `bis ${dayYear(d)}` : 'noch nichts importiert'), partnerNote: (partner) => `Die eigenen Konten von ${partner} stehen nicht hier. Du siehst nur die Buchungen, die ${partner} teilt.`,
    rules: 'Was die App gelernt hat', noAccounts: 'Noch kein Konto. Die erste Datei, die du importierst, eröffnet eines.', noRules: 'Noch nichts. Wähle «Immer», wenn du eine Buchung einordnest.', ruleRange: (min, max) => (min !== null && max !== null ? `${chf(min)} bis ${chf(max)}` : max !== null ? `bis ${chf(max)}` : `ab ${chf(min ?? 0)}`), forget: 'Vergessen', ruleBy: (partner) => `von ${partner}`, forgotten: 'Vergessen. Was schon eingeordnet ist, bleibt so.',
    look: 'Aussehen', themes: { system: 'Wie das Gerät', light: 'Hell', dark: 'Dunkel' }, privacy: 'Wer was sieht',
    changePassword: 'Passwort ändern', changePasswordBody: 'Überall sonst wirst du abgemeldet.', currentPassword: 'Aktuelles Passwort', newPassword: 'Neues Passwort', savePassword: 'Neues Passwort speichern', passwordChanged: 'Dein Passwort ist geändert. Überall sonst bist du abgemeldet.',
    money: 'Euer Geld', onlyYou: 'Nur für dich',
    signedInAs: (name) => `Angemeldet als ${name}`,
  },
}
