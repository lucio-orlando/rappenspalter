import type { ChangeReason, Interval, NextAction, Suggestion, Visibility } from '@rappen/core'
import type { Words } from './en.ts'
import { abs, bare, capital, chf, chfExact, count, dates, firstOf, listWith } from './format.ts'

/** One person is "tu", both together are "voi". */
export const calendar = dates({
  months: ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'],
  short: ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic'],
})
const { monthName, monthYear, periodName, day, dayYear } = calendar
const list = listWith('e')
const rows = (n: number) => count(n, 'movimento', 'movimenti')
const Month = (month: string) => capital(monthName(month))
/** "il 5", but "l’8" and "l’11". */
const the = (date: string) => (/-(08|11)$/.test(date) ? 'l’' : 'il ')
const by = (date: string) => (/-(08|11)$/.test(date) ? 'entro l’' : 'entro il ')
const until = (date: string) => (/-(08|11)$/.test(date) ? 'fino all’' : 'fino al ')

const PER: Record<Interval, string> = { monthly: 'al mese', quarterly: 'al trimestre', 'half-yearly': 'al semestre', yearly: 'all’anno' }
const BILL: Record<Interval, string> = { monthly: 'mensile', quarterly: 'trimestrale', 'half-yearly': 'semestrale', yearly: 'annuale' }

export const t: Words = {
  app: 'Rappenspalter',
  promise: 'Dieci minuti al mese, e sapete cosa cambiare.',
  language: { title: 'Lingua', note: (partner) => `Solo per te. ${partner} ha la sua.` },
  nav: { month: 'Mese', review: 'Ordina', savings: 'Risparmi', bills: 'Fatture', spending: 'Spese', ahead: 'Futuro', import: 'Importa', safety: 'Sicurezza', household: 'Famiglia', logout: 'Esci', main: 'Menu principale', skip: 'Vai al contenuto' },
  common: {
    importFile: 'Importa un file',
    cancel: 'Annulla', close: 'Chiudi', save: 'Salva', undo: 'Annulla', retry: 'Riprova', back: 'Indietro', remove: 'Rimuovi', delete: 'Elimina', loading: 'Un momento',
    around: (date) => `intorno al ${date}`,
  },

  errors: {
    'login-failed': 'Questa e-mail e questa password non vanno insieme. Controllale e riprova.',
    'too-many-attempts': 'Troppi tentativi. Aspetta un minuto e riprova.',
    'signed-out': 'La sessione è terminata. Accedi per continuare.',
    'not-found': 'Questo non c’è più. Torna indietro e scegli altro.',
    invalid: 'Così non va. Controlla quello che hai inserito e riprova.',
    'file-too-large': 'È troppo in una volta: 10 MB per file, 40 MB in tutto. Prendi meno file o un periodo più breve.',
    'splits-do-not-balance': 'Le parti non danno l’importo totale.',
    'transfer-is-shared': 'I trasferimenti non contano in nessun totale, quindi non c’è niente da nascondere.',
    'import-not-ready': 'Per un file manca ancora una risposta. Non è stato importato niente.',
    'already-running': 'State già provando qualcosa in questa categoria. Prima portatelo a termine.',
    'baseline-too-short': 'Non c’è ancora un confronto. Importa prima almeno tre mesi completi.',
    'not-ready': 'Questo passo non è ancora aperto. Ricarica la pagina per vedere a che punto siete.',
    'setup-code-wrong': 'Questo non è il codice di configurazione. Sta nelle impostazioni del server, come SETUP_CODE.',
    'phone-code-wrong': 'Questo codice non va bene. L’app ne mostra uno nuovo ogni mezzo minuto, e un codice di recupero vale una volta sola.',
    'code-wrong': 'Questo codice non vale più o contiene un errore di battitura. Controllalo o fattene dare uno nuovo.',
    'proof-needed': 'Prima conferma che sei tu.',
    'password-wrong': 'Questa non è la tua password attuale.',
    'password-weak': 'Questa password è troppo facile da indovinare. Prendi più parole che non c’entrano tra loro.',
    'password-outdated': 'Per internet questa password è troppo facile da indovinare. Scegline una nuova con «Password dimenticata?».',
    'link-wrong': 'Questo link non vale più. Funziona una volta, per 30 minuti. Chiedine uno nuovo.',
    'name-taken': 'Qui c’è già una categoria con questo nome.',
    'email-taken': 'Questa e-mail è già usata qui. Prendine un’altra.',
    'balance-changed': 'Quello che c’è tra voi è cambiato. Non è stato registrato niente. Controlla il nuovo importo.',
    'too-late-to-undo': 'Non si può più annullare: nel frattempo è stato inserito altro.',
    unexpected: 'Qualcosa si è rotto da parte nostra. Non è cambiato niente. Riprova.',
    offline: 'L’app non raggiunge il suo server. Controlla che sia acceso e riprova.',
  },
  errorTitle: 'Il caricamento non è riuscito',
  crashed: { title: 'Questa pagina è inciampata', body: 'I tuoi dati stanno bene. Ricarica per continuare.', action: 'Ricarica' },
  notFound: { title: 'Qui non c’è niente', body: 'Questo indirizzo non porta da nessuna parte.', action: 'Vai al tuo mese' },

  login: {
    title: 'È bello rivederti.',
    email: 'E-mail', password: 'Password', submit: 'Accedi',
    demo: 'Dai un’occhiata', demoBody: 'Lea e Marco sono inventati, e anche i loro soldi.',
    openDemo: 'Questa copia è solo tua e viene eliminata dopo un giorno. Per favore non importare file tuoi.',
    as: (name) => `Continua come ${name}`, or: 'O con la tua password',
    forgot: 'Password dimenticata?',
    stay: 'Tieni aperta la sessione per 14 giorni', stayHint: 'Solo se nessun altro usa questo computer.',
    ended: 'La sessione è stata chiusa dopo 15 minuti senza attività.',
    stillThere: 'Ci sei ancora?', stillThereBody: 'Tra meno di un minuto la sessione si chiude, così nessun altro vede i vostri soldi.', here: 'Ci sono',
  },
  secondStep: {
    title: 'Il tuo telefono come seconda chiave', why: 'Questa app è su internet. Per questo, oltre alla password, chiede un codice che conosce solo il tuo telefono.',
    needsApp: 'Ti serve un’app di autenticazione sul telefono, per esempio Google Authenticator, 2FAS o «Password» su iPhone.', haveApp: 'Ce l’ho',
    scan: 'Inquadra questo con l’app:', picture: 'Immagine per l’app di autenticazione', openHere: 'Apri su questo telefono', orType: 'Oppure scrivi questa chiave nell’app:',
    code: 'Codice dell’app', codeHint: 'Sei cifre. L’app ne mostra di nuove ogni mezzo minuto.', confirm: 'Controlla il codice',
    enterTitle: 'E adesso il codice', enterBody: 'Apri l’app di autenticazione sul telefono. Mostra sei cifre per Rappenspalter.',
    useRecovery: 'Non ho il telefono', useApp: 'Usa comunque l’app', recoveryCode: 'Codice di emergenza', recoveryBody: 'Prendi uno dei codici di emergenza che hai conservato. Ognuno funziona una volta.',
    codesTitle: 'Per il giorno in cui il telefono non c’è più', codesBody: 'Con uno di questi codici entri lo stesso. Ognuno funziona una volta. Si vedono solo adesso: conservali con i documenti importanti, non sul telefono.',
    copy: 'Copia', copied: 'Copiato', save: 'Salva come file', kept: 'Li ho messi in un posto sicuro', done: 'Fatto',
  },

  reset: {
    forgotTitle: 'Password dimenticata?', forgotBody: 'Ti mandiamo un link per sceglierne una nuova.', send: 'Manda il link',
    sentTitle: 'Guarda nella tua casella', sentBody: 'Se questa e-mail ha un accesso qui, il link è in arrivo. Funziona per 30 minuti. Non c’è niente? Guarda nella cartella spam.',
    tooMany: 'Troppe richieste per ora. Guarda nella tua casella, anche nello spam: forse un link c’è già. Altrimenti riprova tra un’ora.',
    noMail: 'Questa app non può mandare e-mail. Chi la gestisce può creare un link per una nuova password. Il README spiega come.',
    title: 'Scegli una nuova password', body: 'Dopo, tutte le sessioni saranno chiuse.', another: 'Mandami un nuovo link',
    doneTitle: 'La tua nuova password è attiva', doneBody: 'Usala adesso per accedere.',
  },

  safety: {
    title: 'Accesso e sicurezza', lead: 'La tua password, il telefono come seconda chiave e dove hai una sessione aperta.',
    login: 'Come accedi', codes: 'Codici di emergenza',
    secondStep: 'Il tuo telefono come seconda chiave', on: 'È attivo: per accedere servono la password e un codice del telefono.',
    offer: 'Vuoi usare il telefono come seconda chiave? Così nessuno entra solo con la tua password, e per impostarlo basta un minuto.',
    codesLeft: (n) => (n === 1 ? 'Resta un codice di emergenza.' : `Restano ${n} codici di emergenza.`),
    setUp: 'Imposta', newPhone: 'Usa un altro telefono', newCodes: 'Crea nuovi codici di emergenza', turnOff: 'Disattiva', offBody: 'Dopo, per entrare basta la password.',
    prove: 'Prima dimostra che sei tu.', oldCodes: 'Il server ha un nuovo segreto. Crea nuovi codici di emergenza: quelli vecchi smetteranno di funzionare.', codeOrRecovery: 'Codice dell’app o codice di emergenza',
    devices: 'Dove hai una sessione aperta', here: 'qui', since: (at, address) => `da ${at}, indirizzo ${address}`,
    lastUsed: (at, from) => `ultimo uso ${at}, da ${from}`, end: 'Chiudi', endOne: (device) => `Chiudi la sessione su ${device}`, ended: 'Quella sessione è chiusa.', devicesNote: '«Esci» nel menu le chiude tutte insieme.',
    backups: 'Backup', lastBackup: (at) => `L’ultimo riuscito è del ${at}. Se ne fa uno ogni giorno.`, noBackup: 'Non ce n’è ancora nessuno. Il primo viene fatto subito dopo l’avvio.', backupLate: 'Da più di un giorno non c’è un backup riuscito. Chi gestisce il server dovrebbe controllare.',
    events: 'Che cosa è successo', noEvents: 'Ancora niente.', more: (n) => `Mostra altri ${n}`, eventsNote: 'Lo vedi solo tu. Viene cancellato al più tardi dopo 90 giorni. C’è qualcosa che non riconosci? Cambia la password.',
    kinds: { login: 'Accesso', 'wrong-password': 'Password sbagliata', 'wrong-code': 'Codice sbagliato', 'password-only': 'Password giusta, ma mancava il codice', 'password-outdated': 'Password giusta, ma troppo facile per un server', 'recovery-code': 'Codice di emergenza usato', 'password-changed': 'Password cambiata', 'reset-asked': 'Link per una nuova password inviato', 'password-reset': 'Nuova password scelta con il link', 'second-step-on': 'Telefono impostato come seconda chiave', 'second-step-off': 'Seconda chiave disattivata', 'new-codes': 'Nuovi codici di emergenza', invited: 'Codice creato per l’altra persona', 'invite-withdrawn': 'Codice ritirato', 'partner-joined': 'L’altra persona è entrata', 'session-moved': 'Un accesso è arrivato da un altro browser', 'session-ended': 'Altro accesso terminato', 'logged-out': 'Tutte le sessioni chiuse' },
  },

  setup: {
    title: 'Configurazione', leave: 'Finisci più tardi', next: 'Avanti', later: 'Lo faccio più tardi', goOn: 'Continua senza altri file', again: 'Ripeti la configurazione',
    steps: { you: 'Tu', partner: 'In due', accounts: 'Conti', settings: 'Impostazioni', import: 'Primo file', salary: 'Stipendio', ready: 'Pronto' },
    stepOf: (n, all, name) => `Passo ${n} di ${all}: ${name}`,
    youTitle: 'Ti diamo il benvenuto. Chi sei?', youBody: 'Ci vogliono circa cinque minuti. Tutto resta su questo computer.', youBodyServer: 'Ci vogliono circa cinque minuti. Tutto resta su questo server.', setupCode: 'Codice di configurazione', setupCodeHint: 'Si trova nelle impostazioni di questo server, come SETUP_CODE.',
    yourName: 'Il tuo nome', emailHint: 'Solo per accedere. Non ci arriva mai niente.', emailHintMail: 'Per accedere e per le e-mail sul tuo accesso. Mai niente sui soldi.',
    passwordHint: (n) => `Almeno ${n} caratteri.`, showPassword: 'Mostra la password',
    noReset: 'Conservala in un posto sicuro. Se la dimentichi, può aiutarti solo chi gestisce questa app.', passwordIdea: 'L’ideale sono più parole che non c’entrano tra loro.',
    partnerTitle: 'Con chi condividi i tuoi soldi?', partnerBody: 'Per ora basta un nome. Questa persona sceglierà più tardi la propria password, e tu non la vedrai mai.', partnerName: 'Il suo nome',
    accountsTitle: 'Quali conti usate?', accountsBody: (partner) => `Aggiungi quelli che vuoi importare: il conto comune, il tuo, la tua carta di credito. ${partner} aggiungerà i propri.`,
    iban: 'IBAN (facoltativo)', ibanHint: 'Così l’app riconosce da sola i file di questo conto.', ibanWrong: 'Questo IBAN è incompleto o contiene un errore di battitura.',
    another: 'Aggiungi un altro conto', removeOne: (name) => `Rimuovi ${name}`, removed: (name) => `${name}: conto rimosso.`,
    settingsTitle: (partner) => `Cosa vede ${partner}`, settingsBody: (partner) => `I conti comuni li vedete sempre sia tu sia ${partner}. Anche i movimenti dei tuoi conti all’inizio sono condivisi, e per ognuno decidi tu cosa vede ${partner}.`,
    settingsHow: 'Per cambiarlo, apri un movimento e scegli un livello. Puoi farlo in ogni momento.',
    importTitle: 'Il tuo primo file della banca',
    importHow: ['Accedi al tuo e-banking e cerca «Esporta» o «Scarica» vicino ai movimenti.', 'Scegli camt.053 se la tua banca lo offre, altrimenti CSV.', 'Prendi se puoi gli ultimi dodici mesi. Tre bastano per iniziare, e con di più l’app trova anche le fatture annuali.'],
    salaryTitle: 'Quanto guadagni?', salaryBody: (partner) => `Così l’app prevede i vostri prossimi 12 mesi. Li trovi sotto Futuro e lì puoi cambiare tutto in ogni momento. Anche ${partner} vede queste cifre e può aggiungere il proprio stipendio.`,
    readyTitle: (name) => `Tutto pronto, ${name}.`, readyBody: 'D’ora in poi bastano dieci minuti, una volta al mese.', finish: 'Vai al tuo mese',
    routine: [['Importa', 'Ognuno carica gli ultimi file della banca. Quello che c’è già non viene mai aggiunto due volte.'], ['Ordina', 'Assegnate i pochi negozi che l’app non conosce ancora. Li ricorderà.'], ['Bilancio', 'Dite cosa è valso la pena, guardate insieme le risposte e scegliete un obiettivo.']],
    inviteTitle: (partner) => `Fai entrare ${partner}`, inviteBody: (partner) => `A ${partner} serve un codice una volta sola, per scegliere la propria password.`,
    openCode: (partner, until) => `Un codice per ${partner} è ancora valido, fino al ${until}. Per sicurezza viene mostrato una volta sola.`, withdraw: 'Ritira il codice', withdrawn: 'Il codice non vale più.', newCode: 'Crea un codice nuovo',
    makeCode: (partner) => `Crea un codice per ${partner}`, codeHowServer: (partner, days) => `Dallo a ${partner} di persona o al telefono. Nella pagina di accesso si entra con «Ho un codice». Funziona una volta, per ${days} giorni. Un codice nuovo lo sostituisce.`,
    codeHow: (partner, days) => `Scrivilo per ${partner}. Nella pagina di accesso di questo computer si entra con «Ho un codice». Funziona una volta, per ${days} giorni. Un codice nuovo lo sostituisce.`,
    handOver: (partner) => `Ora c’è ${partner}`,
    haveCode: 'Ho un codice', joinTitle: 'È bello che tu sia qui.', joinBody: 'Scegli la tua password. Nessun altro la saprà.', code: 'Codice', join: 'Partecipa', toLogin: 'Vai all’accesso',
  },

  year: {
    title: 'Bilancio dell’anno', link: (year) => `Tutto il ${year}`, go: (year) => `Vai al ${year}`, keys: 'Le frecce sinistra e destra cambiano anno.',
    kept: 'Vi sono rimasti', keptTail: (year, soFar) => `${soFar ? 'finora ' : ''}nel ${year}.`,
    short: () => 'Avete speso', shortTail: (year, soFar) => `più di quanto è entrato, ${soFar ? 'finora ' : ''}nel ${year}.`,
    counted: (months) => (months === 1 ? 'Da un mese concluso.' : `Da ${months} mesi conclusi.`),
    months: 'Mese per mese',
    compared: (months, before) => `Rispetto al ${before}, sui ${months} mesi che i due anni hanno in comune`,
    nothingToCompare: 'Non c’è ancora niente da confrontare: servono tre mesi che entrambi gli anni hanno.',
    unsorted: (amount) => `${chf(amount)} dei mesi confrontati non sono ancora in nessuna categoria, quindi questo può ancora cambiare.`,
    nothingChanged: (before) => `Rispetto al ${before} è cambiato poco.`,
    was: (actual, before, prior) => `${chf(actual)}, nel ${before} erano ${chf(prior)}`,
    worth: 'Cosa è valso la pena', worthAside: 'Negozi che avete valutato in due', worthNone: 'Nei bilanci di quest’anno nessun negozio ha abbastanza risposte da voi due.',
    saved: 'Cosa avete risparmiato', cameIn: 'Entrate', wentOut: 'Spese', stayed: 'Rimasto', missing: 'Mancato',
    proven: (amount, year) => `Gli esperimenti conclusi nel ${year} hanno dimostrato un risparmio di ${chf(amount)}. È quanto si è speso in meno, non sono soldi in più.`,
    provenNone: (year) => `Nessun esperimento concluso nel ${year} ha dimostrato un risparmio.`,
    tagsAside: 'Spese condivise',
    empty: { title: 'Ancora nessun anno da rivedere', body: 'Importate un file della banca. Appena un suo mese è finito, qui compare l’anno.' },
  },
  overview: {
    kept: 'Vi sono rimasti', short: 'Vi sono mancati', keptSoFar: 'Finora vi restano', shortSoFar: 'Finora vi mancano',
    inMonth: (month, difference) => {
      const place = `a ${monthName(month)}`
      if (difference === null) return `${place}.`
      if (Math.abs(difference) < 2000) return `${place}, più o meno come al solito.`
      return `${place}, ${abs(difference)} in ${difference > 0 ? 'più' : 'meno'} del solito.`
    },
    soFar: (month) => `a ${monthName(month)}. Il mese non è ancora finito.`,
    mayHide: 'Le spese nascoste forse non sono comprese.',
    previous: (month) => `Vai a ${monthYear(month)}`, next: (month) => `Vai a ${monthYear(month)}`,
    keys: 'Con le frecce sinistra e destra passi da un mese all’altro.',
    chartTitle: 'Quanto resta, mese per mese',
    square: (amount) => `Un quadretto vale ${chf(amount)}.`,
    usual: (amount) => `La linea tratteggiata mostra il solito: ${chf(amount)}.`,
    chartText: (months) => `Quanto resta ogni mese. ${months.map((m) => `${capital(monthYear(m.month))}: ${chf(m.kept)}`).join('. ')}.`,
    spent: 'Dove sono andati', spentTotal: (amount) => `${chf(amount)} spesi`,
    fixed: 'Fisse', flexible: 'Flessibili', unsorted: 'Non ancora assegnato', private: 'Private',
    goal: 'Il vostro obiettivo di questo mese',
    invested: (invested, kept) => (invested < 0 ? `${abs(invested)} vengono dai vostri investimenti. Non è un’entrata.` : invested <= kept ? `Di questi, ${chf(invested)} sono investiti.` : `${chf(invested)} sono andati in investimenti. Non è una spesa.`),
    double: {
      title: 'Addebitato due volte?', lead: 'Stesso negozio, stesso importo, entro tre giorni. Anche due biglietti per due persone si presentano così.',
      row: (amount, first, second) => `${chfExact(amount)} ${first === second ? `due volte ${the(first)}${day(first)}` : `${the(first)}${first.slice(0, 7) === second.slice(0, 7) ? Number(first.slice(8)) : day(first)} e ${the(second)}${day(second)}`}`,
      fine: 'Sono giusti entrambi', claim: 'Chiedi il rimborso', waiting: (amount) => `Aspettate ${chfExact(amount)} di rimborso. Questo avviso sparisce quando il rimborso è importato.`, settled: 'È risolto',
      saidFine: 'Bene. Restano entrambi gli addebiti.', saidClaimed: (name) => `Annotato. Scrivi a ${name}, e questo resta qui finché arriva il rimborso.`,
    },
    changed: 'Cosa è cambiato', nothingChanged: 'Niente di particolare. Un mese come gli altri.',
    tooEarly: 'Dopo tre mesi c’è abbastanza per confrontare.',
    usualTick: 'Importo abituale',
    allRows: 'Tutti i movimenti di questo mese',
    more: (n) => `Mostra ${n} più piccole`, fewer: 'Mostra meno',
    privateOpen: (mine, partner) =>
      mine === 0
        ? `Quando avrete finito il bilancio in due, forse a questo mese si aggiungerà un totale privato di ${partner}.`
        : `Le tue spese private sono ${chf(mine)}. ${partner} vedrà solo questa cifra quando avrete finito il bilancio in due.`,
    privateClosed: (mine, partner, name) =>
      mine === 0 && partner === 0
        ? 'Nessuno di voi ha avuto spese private.'
        : `Le spese private sono nei totali: ${list([...(mine ? [`${chf(mine)} da te`] : []), ...(partner ? [`${chf(partner)} da ${name}`] : [])])}.`,
    empty: { title: 'Inizia con un file della banca', body: 'Trascina qui un’esportazione della tua banca, e appare il tuo primo mese.' },
  },
  change: {
    amount: (difference) => `${abs(difference)} in ${difference > 0 ? 'più' : 'meno'}`,
    reason: (r: ChangeReason): string => {
      switch (r.type) {
        case 'new-merchant': return `${r.merchantName} è nuovo questo mese: ${chf(r.amount)}.`
        case 'merchant-more': return `Soprattutto ${r.merchantName}, ${chf(r.amount)} in più del solito.`
        case 'merchant-less': return `Soprattutto ${r.merchantName}, ${chf(r.amount)} in meno del solito.`
        case 'merchant-gone': return `Niente da ${r.merchantName} questo mese.`
        case 'more-often': return r.count > r.usualCount ? `${count(r.count, 'acquisto', 'acquisti')} invece dei soliti ${r.usualCount}.` : 'Tanti acquisti quanti al solito, ma più grandi.'
        case 'less-often': return r.count < r.usualCount ? `${count(r.count, 'acquisto', 'acquisti')} invece dei soliti ${r.usualCount}.` : 'Tanti acquisti quanti al solito, ma più piccoli.'
        case 'irregular-bill': return `È arrivata la fattura ${BILL[r.interval]} di ${r.merchantName}: ${chf(r.amount)}.`
        case 'refund': return `${r.merchantName} ha rimborsato ${chf(r.amount)}.`
      }
    },
  },
  action: {
    text: (a: NextAction, partner: string): string => {
      switch (a.type) {
        case 'import': return `Mancano i file di ${monthName(a.month)}.`
        case 'review': return `${rows(a.count)} ${a.count === 1 ? 'richiede' : 'richiedono'} un’occhiata.`
        case 'check-in': return a.partnerDone ? `${partner} ha finito di valutare. La tua parte richiede circa dieci minuti.` : `${Month(a.month)} è finito. Riguardatelo insieme, in circa dieci minuti.`
        case 'waiting': return `La tua parte di ${monthName(a.month)} è fatta. Ora tocca a ${partner}.`
        case 'contract': return `Decidete su ${a.name} ${by(a.cancelBy)}${day(a.cancelBy)}.`
        case 'suggestion': return a.rise ? `${a.rise.category}: ${chf(a.rise.above)} più del solito, in ${monthName(a.rise.month)}. C’è un’idea per questo.` : `C’è un’idea che potrebbe far risparmiare ${chf(a.yearly)} all’anno.`
        case 'none': return 'Niente da fare. Al mese prossimo.'
      }
    },
    button: (a: NextAction): string => {
      switch (a.type) {
        case 'import': return 'Importa i file'
        case 'review': return 'Ordina ora'
        case 'check-in': return `${a.started ? 'Continua' : 'Inizia'} il bilancio di ${monthName(a.month)}`
        case 'waiting': return ''
        case 'contract': return 'Guarda i contratti'
        case 'suggestion': return 'Guarda l’idea'
        case 'none': return ''
      }
    },
  },

  rows: {
    title: 'Movimenti', titleIn: (category, period) => (period ? `${category}, ${periodName(period)}` : category),
    search: 'Ricerca', searchHint: 'Negozio o testo', month: 'Mese o anno', category: 'Categoria', allMonths: 'Tutti i mesi', wholeYear: (year) => `Tutto il ${year}`, allCategories: 'Tutte le categorie',
    summary: (n, total, isOneThing) => `${rows(n)}, ${chfExact(total)}${isOneThing ? '' : ' senza trasferimenti'}`, page: (from, to) => `Da ${from} a ${to}`,
    save: 'Salva come CSV', saveHint: 'Per un foglio di calcolo o la dichiarazione d’imposta. Contiene esattamente questi movimenti, anche quelli che vedi solo tu.',
    unsorted: 'Non ancora assegnato',
    show: 'Mostra', types: { spending: 'Spese', income: 'Entrate', all: 'Tutto' }, where: 'Dove sono andati',
    filters: 'Filtri', moreFilters: 'Più filtri', fewerFilters: 'Meno filtri', clear: 'Togli tutti i filtri', remove: (what) => `Togli il filtro: ${what}`,
    from: 'Dal giorno', to: 'Al giorno', min: 'Almeno', max: 'Al massimo', account: 'Conto', allAccounts: 'Tutti i conti', sharedBy: (partner) => `Condivisi da ${partner}`,
    order: 'Ordine', newest: 'Prima i più recenti', largest: 'Prima i più grandi',
    anyTag: 'Tutte le etichette',
    chips: { tag: (name) => `etichetta ${name}`, from: (d) => `da: ${d}`, to: (d) => `fino a: ${d}`, min: (amount) => `almeno ${amount}`, max: (amount) => `al massimo ${amount}` },
    type: { transfer: 'Trasferimento', 'card-bill': 'Fattura della carta, gli acquisti sono elencati uno per uno', 'missing-card': 'Carta, mancano i dettagli' },
    split: (n) => `Diviso in ${n}`,
    more: 'Altri 100 movimenti', newer: '100 movimenti precedenti',
    empty: { title: 'Nessun movimento corrisponde', body: 'Prova un altro mese o cancella la ricerca.', action: 'Cancella tutto' },
  },
  trends: {
    see: (month) => `Guarda ${monthName(month)}`, whatIn: (month) => `Cosa c’era in ${monthName(month)}?`, calm: (n) => `Mostra le ${n} rimaste uguali`,
    title: 'Andamento', lead: 'Come si è mosso il vostro denaro, nei mesi conclusi.', link: 'Vedi tutto l’andamento', over: 'Nel tempo',
    period: 'Periodo', months: (n) => `${n} mesi`, missing: 'Manca un file per questo mese', open: (month) => `Apri ${monthName(month)}`,
    in: 'Entrate', out: 'Uscite', kept: 'Rimasto', balance: 'Sui vostri conti',
    flow: 'Entrate e uscite', flowHint: 'La colonna mostra le uscite, la linea sopra le entrate. Lo spazio tra le due è quello che è rimasto.',
    categories: 'Categoria per categoria', categoriesHint: 'In verde gli ultimi tre mesi. Sotto trovate la differenza rispetto ai mesi precedenti. Ogni grafico ha la sua scala.',
    order: 'Ordine', largest: 'Prima le più grandi', changed: 'Più cambiate', all: 'Tutte le categorie',
    average: (amount) => `${chf(amount)} al mese`, averageTail: 'al mese in media', total: (amount, n) => `${chf(amount)} in ${count(n, 'mese', 'mesi')}`,
    change: (by) => `${abs(by)} al mese in ${by > 0 ? 'più' : 'meno'} di prima`, same: 'Più o meno come prima', tooEarly: 'Troppo presto per confrontare',
    monthly: 'Mese per mese', spent: 'Speso', compare: 'Confronta con l’anno prima', yearBefore: 'Anno prima', usual: (amount) => `La linea tratteggiata mostra un mese abituale: ${chf(amount)}.`,
    shops: 'Dove avete speso', purchases: (n, each) => `${count(n, 'acquisto', 'acquisti')}${n > 1 ? `, circa ${chf(each)} l’uno` : ''}`, allRows: 'Tutti i movimenti',
    table: 'Mostra come tabella', hideTable: 'Nascondi la tabella',
    empty: { title: 'Ancora nessun mese concluso', body: 'Importate un file della banca. Quando un mese è concluso, qui vedete come vanno le cose.' },
  },
  tags: {
    title: 'Etichette', one: 'Etichetta', gone: 'Etichetta eliminata', all: 'Elenco', lead: 'Nomi per ciò che va insieme, per esempio una vacanza. Ognuno somma quanto è costato.',
    new: 'Nuova etichetta', createIt: 'Crea l’etichetta', name: 'Nome', shared: (partner) => `Il nome lo vedete sia tu sia ${partner}.`, taken: 'C’è già un’etichetta con questo nome.',
    search: 'Cerca un’etichetta', none: (typed) => `Nessuna etichetta si chiama «${typed}».`, showAll: (n) => `Mostra tutte le ${n}`,
    empty: { title: 'Ancora nessuna etichetta', body: 'Dopo una vacanza, date un nome a quei giorni, per esempio Italia, e guardate quanto è costato tutto.' },
    unused: 'Ancora niente', rows: (n) => rows(n),
    days: (from, to) => (from === to ? dayYear(from) : `${firstOf(from, to, calendar)}${from.slice(0, 7) === to.slice(0, 7) ? '–' : ' – '}${dayYear(to)}`),
    add: 'Aggiungi spese', nothingYet: 'Non c’è ancora niente. Aggiungi le spese dei giorni in questione.',
    period: {
      from: 'Primo giorno', to: 'Ultimo giorno', pick: 'Scegli il primo e l’ultimo giorno. Vedi cosa è stato speso e scegli cosa c’entra.', backwards: 'L’ultimo giorno viene prima del primo.',
      nothing: 'In questi giorni non ci sono spese che mancano ancora.', more: 'Qui ci sono solo le 500 più recenti. Scegli un periodo più breve per vedere tutto.',
      tickAll: 'Spunta tutto', tickNone: 'Togli tutto', anyway: 'Sarebbero arrivate comunque', anywayHint: 'Spese fisse, come l’affitto. Spunta quello che c’entra.',
      add: 'Aggiungi', added: (n) => `${count(n, 'movimento aggiunto', 'movimenti aggiunti')}.`,
    },
    allOf: (name) => `Tutto di ${name}`, toAll: 'Tutte le etichette',
    rename: 'Rinomina', renamed: 'Rinominata.', deleteAsk: (name) => `Eliminare ${name}?`, deleteBody: 'I movimenti restano come sono. Sparisce solo l’etichetta.', deleted: (name) => `${name} è stata eliminata.`,
    addOne: 'Aggiungi un’etichetta', findOrName: 'Cerca o dai un nome nuovo', create: (name) => `Aggiungi «${name}»`, remove: (name) => `Rimuovi l’etichetta ${name}`,
    added: (name) => `Aggiunto a ${name}.`, removed: (name) => `Tolto da ${name}.`, onThis: 'Questo movimento ce l’ha già.',
  },

  limits: {
    set: 'Imposta limiti', title: 'Limiti', lead: 'Un importo al mese per le spese flessibili, uguale per voi due. Le spese private non contano. Un campo vuoto vuol dire nessun limite.',
    usual: (amount) => `Di solito ${chf(amount)}`, bad: 'Scrivi un importo o lascia vuoto.', saved: 'Limiti salvati.',
    of: (name, spent, limit) => `${name}: ${chf(spent)} di ${chf(limit)}`,
    over: (name, amount) => `${name}: ${amount} oltre il limite`,
  },
  shared: {
    title: 'Tra voi', offTitle: 'Dividete ciò che pagate per voi due',
    offBody: 'Scegliete come dividere, e l’app somma ciò che ognuno ha pagato per voi due. Una frase dice poi chi dà quanto a chi, così siete pari.', choose: 'Scegli come dividere',
    theyOwe: (name) => `${name} ti deve`, youOwe: (name) => `Devi a ${name}`, even: 'Siete pari', settle: 'Saldato', iPaid: (name) => `Ho pagato ${name}`, theyPaid: (name) => `${name} mi ha pagato`,
    stillTheirs: 'Ancora da ricevere', stillMine: 'Ancora da pagare',
    howMuch: (amount) => `Come si arriva a ${chf(amount)}`, ofShared: 'Quello che era per entrambi, dopo averlo diviso', ofOnly: 'Quello che era solo per l’altra persona', ofSettled: 'Già restituito',
    paid: 'Cosa avete pagato per voi due', you: 'Tu', joint: 'Conto comune', none: (day) => `Ancora niente da contare. Qui compare ciò che pagate per voi due dal ${day}.`,
    notIn: 'I movimenti privati non ci sono, e nemmeno ciò che qualcuno paga solo per sé. Il conto comune vale come pagato da voi due, quindi tra voi non cambia nulla.',
    settled: 'Saldato finora', paidYou: (name, amount) => `${name} ti ha pagato ${chfExact(amount)}`, youPaid: (name, amount) => `Hai pagato a ${name} ${chfExact(amount)}`,
    removeFrom: (day, amount) => `Rimuovi il saldo di ${chfExact(amount)} del ${day}`, removed: 'Rimosso.', noted: 'Annotato.',
    how: 'Come dividete', half: (day) => `Metà per uno, dal ${day}.`, bySalary: (day, mine, name, theirs) => `Secondo lo stipendio dal ${day}: tu ${mine} %, ${name} ${theirs} %.`,
    since: (day) => `Si conta dal ${day}.`, change: 'Cambia', changeHow: 'Cambia come dividete',
    own: 'Ognuno paga per sé', ownNone: 'Niente. Tutto ciò che spendete viene contato.', ownChange: 'Cambia ciò che ognuno paga per sé',
    ownLead: 'Ciò che spunti non si divide: ognuno paga il suo. Vale per tutti i giorni, anche quelli passati.',
    ownFold: (n) => `Ognuno paga per sé: ${n === 0 ? 'niente' : count(n, 'categoria', 'categorie')}`,
    first: 'Come volete dividere?', both: 'Lo vedete e lo cambiate in due.', way: 'Come', halfName: 'Metà per uno', halfNote: 'Ognuno paga la metà.',
    salaryName: 'Secondo lo stipendio', salaryNote: (mine, name, theirs) => `Tu ${mine} %, ${name} ${theirs} %, secondo gli stipendi in Futuro.`,
    salaryMissing: 'Per questo servono entrambi gli stipendi in Futuro.', toAhead: 'Inserisci gli stipendi',
    from: 'Da quale giorno', fromFirst: 'Ciò che è stato pagato prima di questo giorno non conta.', fromLater: 'Ciò che è stato pagato prima di questo giorno resta contato com’è.',
    raise: (old, now, day) => old === null ? `Salvando, la tua parte è del ${now} % a partire dal ${day}.` : `Salvando, la tua parte passa da ${old} % a ${now} % a partire dal ${day}.`,
    again: (day) => `Dal ${day} si riconta tutto in questo modo.`, badDay: 'Scegli un giorno fino a oggi.', saved: 'Salvato.',
    changedMeanwhile: (isEven) => `Quello che c’è tra voi è cambiato da quando questa finestra è aperta. ${isEven ? 'Ora siete pari.' : 'Questo è il nuovo importo.'}`,
    settleLead: 'Quando i soldi sono passati di mano, annotalo qui. L’app non paga nulla.',
    amountFrom: (name) => `Quanto ti ha pagato ${name}`, amountTo: (name) => `Quanto hai pagato a ${name}`, day: 'In quale giorno',
    badAmount: 'Inserisci un importo, per esempio 240.', badSettled: (day) => `Scegli un giorno dal ${day} a oggi.`,
    stop: 'Non dividere più le spese', stopAsk: 'Non dividere più le spese?', stopBody: 'Per voi due si cancellano il modo di dividere, ciò che ognuno paga per sé e ciò che è stato saldato. I vostri movimenti restano, e anche per chi erano.',
    stopIt: 'Non dividere più', stopped: 'Non dividete più le spese.',
    whoFor: 'Per chi è?', forBoth: 'Per noi due', onlyMe: 'Solo per me', onlyThem: (name) => `Solo per ${name}`,
  },

  row: {
    category: 'Categoria', split: 'Dividi questo movimento', splitEdit: 'Cambia la divisione', privacy: 'Chi lo vede',
    bankText: 'Dalla banca', account: 'Conto', date: 'Data',
    all: (n, name) => `Tutti i ${n} di ${name}`, onlyRowChanged: 'È cambiato solo questo movimento.',
    onlyThis: 'Solo questo', always: (name) => `Sempre per ${name}`,
    ask: (name, category) => `${name} va in ${category}. Solo questo movimento o ogni volta?`,
    affected: (n) => (n === 0 ? 'I movimenti passati non cambiano. Quelli nuovi si assegnano da soli.' : `${count(n, 'movimento passato cambierà', 'movimenti passati cambieranno')} pure. Quelli nuovi si assegnano da soli.`),
    amounts: 'Solo per importi simili', amountsHint: (from, to) => `da ${chf(from)} a ${chf(to)}`,
    changed: (n, category) => (n === 1 ? `Spostato in ${category}.` : `${n} movimenti spostati in ${category}.`),
    notCardBill: 'Non è la fattura della carta', paysCard: 'Paga una carta di credito', paysCardDone: 'Segnato come fattura della carta. Ora lo vedi solo tu.',
    markTransfer: 'È un trasferimento', notTransfer: 'Non è un trasferimento',
    transferNote: 'Soldi tra i vostri conti. Non contano né come entrata né come spesa.',
    cardNote: 'Questa fattura paga acquisti già elencati uno per uno, quindi non viene contata di nuovo.',
    missingCardNote: 'La carta di questa fattura non è mai stata importata. Fino ad allora la fattura conta come spesa.',
    shared: 'È su un conto comune, quindi lo vedete in due.',
    theirs: (name) => `Solo ${name} può cambiare chi vede questo movimento.`,
    marked: 'Segnato come trasferimento.', unmarked: 'Di nuovo un movimento normale.',
  },
  privacy: {
    level: { SHARED: 'Condiviso', TOTAL_ONLY: 'Solo totale', HIDDEN: 'Nascosto' },
    explain: (level: Visibility, partner) =>
      level === 'SHARED' ? `${partner} vede tutto.` : level === 'TOTAL_ONLY' ? `${partner} vede un solo totale privato per il mese, dopo il bilancio.` : `${partner} non vede niente.`,
    done: (level, partner) => (level === 'SHARED' ? `${partner} lo vede di nuovo.` : level === 'TOTAL_ONLY' ? 'Solo l’importo entra nel tuo totale privato.' : `Nascosto a ${partner}.`),
    mark: { TOTAL_ONLY: 'Solo totale', HIDDEN: 'Nascosto, lo vedi solo tu' },
  },
  split: {
    title: (name) => `Dividi ${name}`, part: (n) => `Parte ${n}`, amount: 'Importo', category: 'Categoria',
    rest: 'Il resto', restHint: 'Il resto prende quello che avanza, così i conti tornano sempre.', add: 'Aggiungi una parte', removePart: (n) => `Rimuovi la parte ${n}`,
    tooMuch: (over) => `Sono ${chfExact(over)} di troppo. Riduci una parte.`, pick: 'Scegli una categoria', save: 'Salva la divisione', saved: 'Divisione salvata.',
    of: (total) => `di ${chfExact(total)}`, unreadable: 'Inserisci un importo come 12.50.',
  },

  import: {
    title: 'Importa', lead: 'Esporta un file dalla tua banca e trascinalo in un punto qualsiasi di questa pagina.', leadTouch: 'Esporta un file dalla tua banca, poi sceglilo qui.',
    formats: 'camt.053 (XML) o CSV, fino a 10 MB ciascuno. I file vengono letti, mai conservati.',
    choose: 'Scegli i file', another: 'Aggiungi un altro file', drop: 'Lasciali cadere. Il resto succede qui.', reading: 'Lettura dei tuoi file',
    fileReady: (n, fresh) => (fresh === 0 ? (n === 1 ? 'Il movimento c’è già.' : `I ${n} movimenti ci sono già tutti.`) : fresh === n ? `${rows(n)}, ${n === 1 ? 'nuovo' : 'tutti nuovi'}.` : `${rows(n)}, di cui ${count(fresh, 'nuovo', 'nuovi')}.`),
    period: (from, to) => `${from.slice(0, 4) === to.slice(0, 4) ? day(from) : dayYear(from)} – ${dayYear(to)}`,
    skipped: (n) => `${count(n, 'riga tralasciata', 'righe tralasciate')}: in sospeso, o senza data e importo.`,
    foreign: (n) => `${count(n, 'movimento in un’altra valuta tralasciato', 'movimenti in un’altra valuta tralasciati')}. Qui non c’è un cambio per sommarli.`,
    seen: 'Hai già importato proprio questo file.',
    whichAccount: 'Di quale conto è questo file?', newAccount: 'Un conto nuovo', accountName: 'Nome', accountKind: 'Tipo', accountOwner: 'Di chi è?',
    chooseKind: 'Scegli una risposta.',
    kinds: { BANK: 'Conto bancario', CARD: 'Carta di credito', SAVINGS: 'Conto di risparmio' }, owners: { me: 'Solo mio', both: 'In comune' }, createAccount: 'Aggiungi il conto',
    accountExists: 'Non è stato possibile aggiungere questo conto. Controlla il nome e riprova.',
    removeFile: (name) => `Tralascia ${name}`,
    problems: {
      'unsafe-xml': 'Questo file contiene istruzioni che nessun estratto conto richiede, perciò non è stato aperto. Scaricalo di nuovo dalla tua banca.',
      'broken-xml': 'Questo file è danneggiato. Scaricalo di nuovo dalla tua banca.',
      'not-camt053': 'È XML, ma non un estratto camt.053. Cerca «camt.053» nelle opzioni di esportazione della tua banca.',
      'no-rows': 'Non è stato trovato nessun movimento. Controlla le colonne o esporta un periodo più lungo.',
      'too-large': 'Questo file supera i 10 MB. Esporta un periodo più breve.',
      'unknown-format': 'Non è né camt.053 né CSV. Scegli uno di questi formati nell’esportazione della tua banca.',
      'iban-mismatch': 'Questo estratto è di un altro conto. Scegli quello giusto o aggiungilo.',
    },
    preview: 'Cosa succederà',
    counts: {
      fresh: ['movimento nuovo', 'movimenti nuovi'], known: ['c’è già, resta com’è', 'ci sono già, restano come sono'],
      transfers: ['trasferimento o fattura della carta', 'trasferimenti e fatture della carta'], sorted: ['assegnato per te', 'assegnati per te'], review: ['richiede un’occhiata', 'richiedono un’occhiata'],
    },
    button: (n) => `Importa ${rows(n)}`, nothing: 'In questi file non c’è niente di nuovo.', nothingAction: 'Torna al tuo mese',
    waiting: 'Prima rispondi alla domanda qui sopra.',
    done: (n) => `${count(n, 'movimento importato', 'movimenti importati')}.`, doneSorted: (sorted, transfers) => `${count(sorted, 'assegnato da solo', 'assegnati da soli')}${transfers ? `, ${count(transfers, 'trasferimento trovato', 'trasferimenti trovati')}` : ''}.`,
    toReview: (n) => `Ordina ${rows(n)}`, allSorted: 'Tutto è assegnato.', toMonth: (month) => `Guarda ${monthName(month)}`, undo: 'Togli questa importazione', undone: 'Importazione tolta. Tutto è come prima.',
    history: 'Importazioni precedenti', historyRow: (fresh, account) => (fresh ? `${rows(fresh)} in ${account}` : `Niente di nuovo per ${account}`), wasUndone: 'Tolta',
    undoOne: (name) => `Togli l’importazione di ${name}`,
    confirmTitle: 'Togliere questa importazione?', confirmBody: (n) => `${count(n, 'movimento sparirà', 'movimenti spariranno')}, con tutto quello che vi hai assegnato e diviso. Se un file successivo conteneva gli stessi movimenti, importalo di nuovo per riaverli.`, confirm: 'Togli l’importazione',
  },
  mapping: {
    purchases: 'Sono acquisti?', purchasesLead: 'Quasi tutti gli importi di questo file sono entrate.', purchasesYes: 'Sì, li ho pagati io', purchasesNo: 'No, li ho ricevuti', paid: 'pagato', received: 'ricevuto',
    title: 'È giusto così?', lead: 'Questi sono i primi movimenti del tuo file. Lo controlli una sola volta per conto.',
    titleOpen: 'A questo file serve un piccolo aiuto', leadOpen: 'Rispondi qui sotto a quello che manca. Lo fai una sola volta per conto.',
    fix: 'Qualcosa non va', leftOut: 'Tutte le altre colonne del file vengono tralasciate. Non serve altro.',
    date: 'Quale data conta?', dateHint: 'La data di registrazione, se ce n’è più di una.',
    name: 'Dove si trova il negozio o la persona?', nameHint: 'I movimenti vengono assegnati in base a questo nome.',
    details: 'Cos’altro vuoi tenere?', detailsHint: 'Potrai leggerlo e cercarlo più tardi. Non cambia mai il nome.',
    money: 'Come mostra gli importi il file?', oneColumn: 'Una colonna', twoColumns: 'Uscite ed entrate separate', amount: 'Importo', out: 'Uscite', in: 'Entrate',
    choose: 'Scegli', absent: 'Non in questo file', example: (name, example) => (example ? `${name}: ${example}` : `${name} (vuoto)`),
    more: 'Impostazioni del file', currency: 'Valuta', reference: 'Riferimento bancario', referenceHint: 'Aiuta a riconoscere i movimenti che ci sono già.',
    column: (name, n) => name || `Colonna ${n}`,
    delimiter: 'Separate da', delimiters: { ';': 'Punto e virgola', ',': 'Virgola', '\t': 'Tabulazione', '|': 'Barra' },
    encoding: 'Caratteri', encodings: { 'utf-8': 'Moderno (UTF-8)', 'windows-1252': 'Più vecchio (Windows)' }, dateFormat: 'Formato delle date', headerRow: 'I nomi delle colonne sono alla riga',
    inverted: 'In questo file gli acquisti sono positivi', use: 'Sì, è giusto', useOpen: 'Continua con questi movimenti', change: 'Controlla le colonne',
    missing: { date: 'Manca ancora la data.', text: 'Manca ancora il negozio o la persona.', amount: 'Manca ancora l’importo.' },
    good: (good, all) => (good === all ? `Tutti i ${all} movimenti sono leggibili.` : `${good} righe su ${all} sono movimenti. Le altre vengono tralasciate, per esempio i totali.`), none: 'Nessun movimento è ancora leggibile. Controlla la data e l’importo.',
  },

  review: {
    title: 'Ordina', left: (n) => `ancora ${n}`, group: (n, total) => `${rows(n)}, ${chfExact(total)}`,
    question: 'Che cos’era?', accept: (category) => `Conferma ${category}`, pick: 'Scegli una categoria', otherLabel: 'Tutte le categorie', more: 'Più preciso', parts: 'Più preciso, se vuoi',
    always: (name) => `Ricorda per ${name}`, alwaysHint: (past) => (past ? `Cambia anche ${count(past, 'movimento passato', 'movimenti passati')}.` : 'La prossima volta si assegna da solo.'),
    apartHint: 'Uno di questi è qualcos’altro? Selezionalo.', apart: (n) => `${rows(n)} con una categoria a parte.`, acceptApart: 'Conferma', onlyRow: (date, amount) => `Solo per ${day(date)}, ${chfExact(amount)}`, withOthers: 'Come gli altri',
    split: 'Dividi', privacy: 'Privacy', transfer: 'È un trasferimento', undo: 'Annulla', help: 'Tasti', skip: 'Più tardi', actions: 'Altro per questo gruppo',
    progress: (done, total) => `${done} movimenti su ${total} fatti`,
    transferQuestion: 'Qual è l’altra metà?', transferLead: (amount) => `${chfExact(amount)} sono usciti da un conto e arrivati su un altro. Due entrate corrispondono.`, noneOfThese: 'Nessuna di queste',
    checking: 'Salvataggio, e un’ultima occhiata.', endTitle: 'Tutto in ordine.', endBody: (n, seconds) => `${rows(n)} in ${seconds < 90 ? count(Math.max(1, seconds), 'secondo', 'secondi') : count(Math.round(seconds / 60), 'minuto', 'minuti')}.`,
    endRules: (n) => (n ? `D’ora in poi ${count(n, 'negozio si assegna da solo', 'negozi si assegnano da soli')}.` : ''), endMonth: (month) => `Guarda ${monthName(month)}`,
    skippedTitle: (n) => `${rows(n)} per più tardi.`, again: 'Guardali ora',
    empty: { title: 'Niente da ordinare.', body: 'Ogni movimento ha il suo posto. Quelli nuovi appaiono qui dopo un’importazione.', first: 'Importa il tuo primo file, e quello che l’app non sa assegnare appare qui.' },
    keysTitle: 'Tasti', keys: [['1 – 6', 'Scegli una categoria'], ['Enter', 'Conferma'], ['C', 'Tutte le categorie, con ricerca'], ['↑ ↓', 'Passa da una categoria all’altra'], ['← →', 'Precedente o più tardi'], ['A', 'Ricorda per questo negozio, o no'], ['S', 'Dividi'], ['P', 'Privacy'], ['T', 'Aggiungi un’etichetta'], ['U', 'Annulla'], ['?', 'Questo elenco']],
  },

  bills: {
    title: 'Fatture e contratti',
    reserve: 'Mettete da parte',
    reserveBody: (start) => (start > 0 ? `al mese, e iniziate con ${chf(start)} nel salvadanaio.` : 'al mese.'),
    reserveWhy: 'Così ogni fattura irregolare dei prossimi 12 mesi è coperta quando arriva.',
    noReserve: 'Nessuna fattura irregolare in vista', noReserveBody: 'Quando confermate qui sotto le fatture annuali, semestrali o trimestrali, vedete qui quanto mettere da parte.',
    timeline: 'Quando arrivano le fatture irregolari', timelineText: (items) => items.map((i) => `${i.name}, ${chf(i.amount)}, ${dayYear(i.date)}`).join('. ') + '.',
    found: 'Sono fatture regolari?', foundLead: 'Sembra di sì. Niente conta finché non lo dici tu.', yes: 'Sì, lo è', no: 'No', confirmed: (n) => `${n} è nell’elenco.`, dismissed: (n) => `${n} non comparirà più.`,
    subscriptions: 'Abbonamenti', subscriptionsTotal: (yearly) => `${chf(yearly)} all’anno`, regular: 'Altre fatture regolari',
    aYear: 'all’anno', each: (amount, i) => `${chfExact(amount)} ${PER[i]}`, about: (amount, i) => `circa ${chf(amount)} ${PER[i]}`,
    increase: (from, to, date) => `Da ${chfExact(from)} a ${chfExact(to)} a ${monthName(date)}`,
    ended: (date) => `Forse finito. Visto l’ultima volta ${the(date)}${day(date)}`, next: (date) => `Prossima:\u00a0${day(date)}`,
    worth: 'Ne vale ancora la pena?', answers: ['No', 'Così così', 'Sì'], worthMine: (a) => `Hai detto ${a.toLowerCase()}`, worthBoth: (a, partner, b) => (a === b ? `Tu e ${partner} avete detto ${a.toLowerCase()}` : `Hai detto ${a.toLowerCase()}, ${partner} ha detto ${b.toLowerCase()}`), changeAnswer: 'Cambia',
    notABill: 'Non è una fattura', tidy: 'Qui qualcosa non è una fattura', tidyDone: 'Fatto',
    contracts: 'Contratti', addContract: 'Aggiungi un contratto', noContracts: 'Aggiungi un contratto, e l’app ti ricorda la scadenza 60, 30 e 7 giorni prima.',
    cancelBy: (date, end) => `Disdici ${by(date)}${day(date)} per uscire a ${monthName(end)}`, renews: 'Finisce o si rinnova il', daysLeft: (n) => (n === 0 ? 'Ultimo giorno' : `Ancora ${count(n, 'giorno', 'giorni')}`),
    tooLate: (end) => `La scadenza è passata. Continua dopo ${the(end)}${dayYear(end)}`, waiting: (d) => (d ? `Disdetto. Chiuso quando non arrivano più addebiti intorno al ${day(d)}` : 'Disdetto. Collegalo a una fattura per vedere quando finiscono i pagamenti'), charged: (d) => `Disdetto, ma addebitato di nuovo ${the(d)}${day(d)}`, over: 'Disdetto, e i pagamenti sono finiti',
    letter: 'Scrivi la lettera',
    letterDialog: {
      title: (name) => `Disdici ${name}`, lead: (date) => `Spediscila per raccomandata, al più tardi ${the(date)}${dayYear(date)}.`, language: 'Lingua', text: 'Lettera', hint: 'Completa quello che è tra parentesi. Qui non viene salvato niente.',
      copy: 'Copia', copied: 'Copiato.', copyFailed: 'Il browser non ha permesso di copiare. Seleziona il testo e copialo tu.', print: 'Stampa', sent: 'L’ho spedita',
    },
    markCancelled: 'L’ho disdetto', unmark: 'Non è stato disdetto', edit: 'Modifica', editTitle: 'Modifica il contratto', name: 'Che cos’è?', notice: 'Termine di disdetta', noticeUnit: 'Giorni o mesi', days: 'giorni', months: 'mesi', linked: 'Pagato con', notLinked: 'Nessuna fattura', delivery: 'Sette giorni per la lettera sono già compresi.', removed: 'Contratto rimosso.', saved: 'Contratto salvato.', deadlinePreview: (date) => `Disdici ${by(date)}${dayYear(date)}.`,
    empty: { title: 'Ancora nessuna fattura regolare', body: 'Dopo tre mesi di dati, le fatture che si ripetono appaiono qui da sole. Allora vedete quanto mettere da parte per quelle grosse.' },
  },

  savings: {
    title: 'Risparmi', measured: 'Risparmi misurati finora', nothing: 'Ancora niente di misurato', nothingBody: 'Provate un cambiamento per tre mesi. Poi vedete qui che cosa è rimasto davvero.', body: (n) => `grazie a ${count(n, 'prova riuscita', 'prove riuscite')}. Quello che è costato di più altrove è già tolto.`,
    running: (done) => (done === 0 ? 'Appena iniziata' : `${count(done, 'mese', 'mesi')} su 3`), since: (from) => `da ${monthYear(from)}`, period: (from, to) => (from === to ? capital(monthYear(from)) : `Da ${monthName(from)} a ${monthYear(to)}`),
    baseline: (amount) => `solito ${bare(amount)}`, gross: (c) => `Speso meno per ${c}`, moreSpent: (c) => `Speso di più per ${c}`, shifted: (c) => `Spostato su ${c}`, net: 'Risparmiato davvero', netSoFar: 'Risparmiato finora', netFailed: 'Rimasto alla fine',
    verdict: (outcome, gross, shifted, top, below) => {
      if (outcome === 'proven') return `Ha funzionato. ${below === 3 ? 'Tutti e tre i mesi' : 'Due mesi su tre'} sono rimasti sotto il solito.`
      if (outcome === 'not-proven') return shifted > 0 && top && shifted * 2 > gross ? `Questa non ha retto. ${top} ne ha assorbito ${shifted >= gross ? 'tutto' : 'la maggior parte'}.` : 'Questa non ha retto. Buono a sapersi.'
      return ''
    },
    watched: (names) => (names.length ? `L’app osserva anche ${list(names)}, nel caso i soldi si spostino lì.` : 'Nessun’altra categoria è osservata.'),
    chartText: (points, baseline) => `${baseline === null ? '' : `Solito: ${chf(baseline)}. `}${points.map((p) => `${capital(monthYear(p.month))}: ${chf(p.actual)}`).join('. ')}.`,
    unusual: (month) => `${Month(month)} era insolito, non contarlo`, stop: 'Interrompi', stopped: 'Interrotta prima', tooEarly: 'Non ci sono abbastanza mesi prima dell’inizio per confrontare.', monthsMenu: 'Non contare un mese',
    ideas: 'Idee', noIdeas: 'Nessuna idea al momento. È un buon segno.', ideasLater: 'Le idee nascono dai vostri movimenti, appena ci sono tre mesi completi.', tryIt: 'Provala', notForUs: 'Non fa per noi', declined: 'Via per sei mesi.', yearly: (amount) => `${chf(amount)} all’anno`,
    suggestion: (s: Suggestion) => {
      switch (s.type) {
        case 'unloved-subscription': return { title: `Lasciate perdere ${s.merchantName}`, reason: `Siete d’accordo: non vale ${chfExact(s.perPayment)} ${PER[s.interval]}.` }
        case 'price-increase': return { title: `Chiedetevi se ${s.merchantName} vale ancora la pena`, reason: `A ${monthName(s.date)} è passato da ${chfExact(s.from)} a ${chfExact(s.to)}.` }
        case 'category-up': return { title: `Riportate ${s.categoryName} al solito`, reason: `${chf(s.actual)} a ${monthName(s.month)}, di solito ${chf(s.usual)}. È la differenza se ogni mese fosse così.` }
        case 'small-purchases': return { title: `Saltate più spesso ${s.merchantName}`, reason: `Circa ${s.perMonth} visite al mese da ${chfExact(s.average)}, e per nessuno di voi ne è valsa la pena.` }
      }
    },
    startTitle: 'Provate per tre mesi', what: 'Cosa farete di diverso?', where: 'Quale categoria deve diminuire?', watch: 'Dove potrebbero andare invece i soldi?', watchHint: 'Se queste aumentano, viene tolto dal risparmio.', start: (month) => `Inizia a ${monthName(month)}`, started: 'Iniziata. Il primo risultato arriva dopo un mese completo.', own: 'Provate qualcosa di vostro',
    past: 'Cosa avete provato', measureNote: 'Confrontato con il vostro mese tipico: il valore di mezzo dei sei mesi precedenti.', goals: 'Risparmiate per qualcosa? Obiettivi di risparmio', watchMore: 'Aggiungi altro',
  },

  checkIn: {
    title: (month) => `Bilancio di ${monthName(month)}`, leave: 'Salva ed esci', steps: { import: 'Importa', review: 'Ordina', rate: 'Valuta', results: 'Risultato', goal: 'Obiettivo', done: 'Fatto' }, stepOf: (n, name) => `Passo ${n} di 5: ${name}`,
    importTitle: (month) => `C’è tutto ${monthName(month)}?`, through: (d) => (d ? `${until(d)}${day(d)}` : 'ancora niente'), complete: 'Completo', incomplete: 'Mancano alcuni giorni', addFiles: 'Aggiungi file', importDone: 'C’è tutto', importAnyway: 'Continua senza',
    reviewTitle: (n) => (n ? `${rows(n)} ${n === 1 ? 'richiede' : 'richiedono'} un’occhiata` : 'Tutto è assegnato'), reviewStart: 'Ordinali ora', reviewWhy: 'Così le cifre del mese sono giuste.', reviewNothing: 'Qui non c’è niente da fare.', reviewLater: 'Più tardi', next: 'Avanti',
    rateTitle: 'Ne è valsa la pena?', rateOf: (n, total) => `${n} di ${total}`, answers: [['Sì', 'Lo ricomprerei'], ['Così così', 'Andava bene'], ['No', 'Potevo farne a meno']], rateSecret: (partner) => `${partner} vede le tue risposte solo dopo aver valutato gli stessi acquisti.`, rateFinish: 'Concludi la valutazione', rateFinishBody: 'Puoi ancora tornare indietro e cambiare una risposta. Dopo sono definitive.', rateDone: 'Era l’ultimo.', rateNone: 'Questo mese non c’è niente da valutare.',
    waitingTitle: (partner) => `Ora tocca a ${partner}.`, waitingBody: (partner, started) => (started ? `${partner} ha iniziato. Appena avrà finito, il risultato si apre qui.` : `Appena anche ${partner} avrà valutato, il risultato si apre qui. Fino ad allora le tue risposte restano a te.`), waitingAction: 'Torna al tuo mese', waitingCheck: 'Guarda di nuovo', resultsKept: (kept, month) => (kept >= 0 ? `A ${monthName(month)} vi sono rimasti ${chf(kept)}.` : `A ${monthName(month)} vi sono mancati ${abs(kept)}.`),
    agreeYes: 'Ne è valsa la pena per voi due', agreeNo: 'Non ne è valsa la pena per nessuno', agreeMeh: 'Andava bene per voi due', differ: (names) => `La pensate diversamente su ${list(names)}.`, talk: 'Parlatene', answer: ['No', 'Così così', 'Sì'], you: 'Tu', agreement: (same, all) => `Siete d’accordo su ${same} di ${all}.`,
    verdict: { cut: 'Nessuno di voi ci tiene. Un buon punto dove tagliare.', keep: 'Piace a voi due. Lasciatelo stare.', talk: 'La vedete diversamente.' }, verdictsTitle: 'In tutti i vostri bilanci',
    toGoal: 'Scegli un obiettivo', seeResults: 'Rivedi il risultato', goalTitle: 'Una cosa per il mese prossimo', goalLead: 'Sceglietene una. Più di una riesce raramente.', goalOwn: 'Qualcosa di vostro', goalAgain: 'Tenete quello del mese scorso', goalOwnHint: 'Per esempio: cucinare la domenica', goalSave: 'È il nostro obiettivo', goalSaved: (partner, mine) => (mine ? 'Il tuo obiettivo' : `${partner} ha scelto questo obiettivo`), goalKeep: 'Bene, facciamo così', goalChange: 'Scegli un altro', goalNone: 'Finisci senza obiettivo',
    doneTitle: (month) => `${Month(month)} è fatto.`, doneBody: (goal) => (goal ? `Il vostro obiettivo: ${goal}.` : 'Al mese prossimo.'), doneAction: 'Torna al tuo mese',
  },

  ahead: {
    tab: 'Previsione', title: 'I prossimi 12 mesi', lead: 'Cosa entra, cosa esce e cosa cresce, se continua così.', form: 'Quello che sapete', result: 'Cosa aspettarsi', details: 'In dettaglio',
    salary: (name) => `Stipendio netto, ${name}`, payments: (name) => `Versamenti all’anno, ${name}`, use: (amount, from) => `Prendi ${chf(amount)} da ${from}`,
    other: 'Altre entrate al mese', otherHint: 'Assegni familiari, affitti, un lavoretto.', spending: 'Un mese normale costa',
    spendingUsual: (amount, months) => `Vuoto conta come al solito: ${chf(amount)}, ${months === 1 ? 'come il vostro ultimo mese' : `il valore mediano dei vostri ultimi ${months} mesi`}, senza fatture annuali.`,
    spendingNeeded: 'Basta una cifra approssimativa. Dopo la prima importazione l’app la conosce.',
    balance: 'Sui vostri conti oggi', balanceHint: 'Tutti i conti insieme, se volete con gli investimenti.', balanceDate: (d) => `Aggiornato al ${dayYear(d)}. Inseritelo di nuovo ogni tanto.`,
    shared: 'Queste cifre le vedete e le cambiate in due.', saved: 'Salvato per voi due.', unreadable: 'Inserisci un importo come 5400.',
    keep: 'In un anno vi restano', lose: 'In un anno vi mancano', have: 'Tra un anno avete',
    more: (kept) => (kept === 0 ? 'come oggi.' : `${abs(kept)} in ${kept > 0 ? 'più' : 'meno'} di oggi.`),
    fromImports: 'Con le entrate abituali delle vostre importazioni. Inserite i vostri stipendi per essere precisi, anche per una tredicesima.', missing: (name) => `Per ${name} non è inserito niente, quindi non conta nessuna entrata.`,
    chart: 'Sui vostri conti alla fine di ogni mese', chartKept: 'Quanto vi è rimasto alla fine di ogni mese',
    chartText: (months) => `${months.map((m) => `${capital(monthYear(m.month))}: ${chf(m.balance)}`).join('. ')}.`,
    year: 'Tutto l’anno', comesIn: 'Entra', goesOut: 'Esce', leftOver: 'Resta', goesOn: 'Se continua così', inYears: (n) => (n === 1 ? 'Tra 1 anno' : `Tra ${n} anni`),
    noGuess: 'Senza interessi, senza guadagni sugli investimenti e senza prezzi che salgono. Sarebbe tirare a indovinare.',
    months: 'Mese per mese', month: 'Mese', in: 'Entra', out: 'Esce', left: 'Resta', bare,
    billsNote: 'Le fatture annuali sono nel loro mese appena le avete confermate.', billsLink: 'Vai alle fatture',
    empty: 'Inserite uno stipendio e quanto costa un mese normale.', emptySalary: 'Inserite uno stipendio.', emptyBody: 'Allora vedete qui cosa portano i prossimi 12 mesi. Dopo la vostra prima importazione l’app completa quello che è abituale.',
  },

  goals: {
    tab: 'Obiettivi', title: 'Obiettivi di risparmio', lead: 'Per cosa volete mettere da parte dei soldi, e se ci riuscite.',
    add: 'Aggiungi un obiettivo di risparmio', change: 'Modifica l’obiettivo di risparmio', both: 'Lo vedete e lo modificate in due.',
    name: 'A cosa serve?', amount: 'Quanto costa', putAside: 'Già messo da parte', putAsideHint: 'Vuoto vale zero.', unreadable: 'Inserisci un importo, per esempio 3000.', tooSmall: 'Inserisci più di 0.', negative: 'Inserisci 0 o più.', tooLarge: (most) => `Inserisci al massimo ${chf(most)}.`,
    by: 'Entro la fine di', month: 'Mese', year: 'Anno',
    of: (putAside, amount) => `${chf(putAside)} di ${chf(amount)}`, until: (month) => `entro la fine di ${monthYear(month)}`,
    reached: 'È tutto messo da parte.', past: (missing) => `Mancano ancora ${chf(missing)}, e non resta nessun mese intero.`,
    perMonth: (amount) => `Mettete da parte ${chf(amount)} al mese.`, enough: (amount) => `Ci riuscite: mettete da parte ${chf(amount)} al mese.`,
    later: (amount, month) => `Non in tempo: servono ${chf(amount)} al mese, e con quello che avanza ci arrivate solo entro la fine di ${monthYear(month)}.`,
    never: (amount) => `Non in vista: servono ${chf(amount)} al mese, e quello che avanza non basta nemmeno in dieci anni.`,
    measured: (from) => `Conta quello che avanza secondo la previsione, da ${monthYear(from)} in poi. Quello che c’è oggi sui conti non conta.`,
    order: 'Vengono prima gli obiettivi con il mese più vicino.', noForecast: 'Per vedere se ci riuscite, indicate quanto guadagnate e spendete.', toForecast: 'Vai alla previsione',
    empty: 'Ancora niente per cui risparmiare.', emptyBody: 'Aggiungete un obiettivo di risparmio e vedete quanto mettere da parte ogni mese.',
    added: 'Obiettivo di risparmio aggiunto.', saved: 'Obiettivo di risparmio salvato.', deleted: 'Obiettivo di risparmio eliminato.', inMonth: (name) => `Obiettivo di risparmio: ${name}`,
  },

  whatIf: {
    title: 'E se', lead: 'In base ai vostri ultimi 12 mesi. Niente qui cambia i vostri dati.', changes: 'Cosa cambierebbe?', result: 'Cosa vorrebbe dire',
    salary: 'Un altro stipendio', salaryNote: 'Inserisci il nuovo importo netto. Lavorare all’80\u00a0% non vuol dire l’80\u00a0% del netto: deduzioni e imposte cambiano a scaglioni. Chiedi all’ufficio del personale o usa un calcolatore del salario netto.', now: (amount) => `ora ${chf(amount)}`, asToday: (amount) => `Vuoto conta come oggi: ${chf(amount)}`, unreadable: 'Inserisci un importo come 1250.50. Fino ad allora conta come oggi.', newNet: 'Nuovo netto al mese', whichSalary: 'Quale stipendio?', whichBill: 'Quale fattura?', slider: (c) => `Quanto per ${c}`,
    bill: 'Un’altra fattura', billPer: (i) => `Nuovo importo ${PER[i]}`, category: 'Più o meno di qualcosa', percent: (n) => (n === 0 ? 'come oggi' : `${Math.abs(n)} % in ${n < 0 ? 'meno' : 'più'}`), about: (amount) => `circa ${chf(amount)} al mese`,
    monthly: 'Qualcosa ogni mese', once: 'Qualcosa una volta', label: 'Che cos’è?', cost: 'Costa', income: 'Rende', direction: 'Direzione', amount: 'Importo', sofar: 'Un mese tipico', inMonth: 'In quale mese?', add: 'Aggiungi un cambiamento', addWhat: 'Che tipo di cambiamento?', remove: (n) => `Rimuovi ${n}`, balance: 'Sui vostri conti oggi', balanceHint: 'Serve solo per il saldo più basso.',
    typical: 'Un mese tipico', worst: 'Il mese più stretto', yearly: 'Tutto l’anno', lowest: 'Saldo più basso', today: 'Oggi', scenario: 'E se',
    sentence: (before, after) => (before === after ? 'Aggiungi un cambiamento per vedere cosa fa a un mese tipico.' : `Un mese tipico vi lascerebbe ${chf(after)} invece di ${chf(before)}.`),
    sentenceHead: 'Un mese tipico vi lascia', diff: (d) => (d === 0 ? 'come oggi' : `${abs(d)} in ${d > 0 ? 'più' : 'meno'} di oggi`), chartText: (months) => months.map((m) => `${capital(monthYear(m.month))}: oggi ${chf(m.before)}, e se ${chf(m.after)}`).join('. ') + '.',
    save: 'Salva questo scenario', saveAs: 'Nome', saved: 'Scenario salvato.', open: 'Scenari salvati', deleted: 'Scenario eliminato.', untitled: 'Nuovo scenario', update: 'Salva i cambiamenti',
    empty: { title: 'Troppo presto per simulare', body: 'Importa almeno tre mesi completi. Poi potrete provarli qui.' },
  },

  picker: {
    title: 'Scegli una categoria', search: 'Cerca una categoria', hint: 'Cerca, per esempio benzina', results: 'Categorie che corrispondono', found: (n) => `${n} trovate`,
    noSpending: 'Non è una spesa', nothing: (typed) => `Non c’è una categoria per «${typed}».`,
    addLead: 'Crearla ora? Puoi cambiarla più tardi sotto Famiglia.', addAlso: (typed) => `Nessuna va bene? Crea «${typed}» come categoria a sé.`,
    addFlexible: 'Crea come flessibile', addFixed: 'Crea come fissa',
    hidden: (name) => `${name}: categoria nascosta.`, showAgain: 'Mostrala di nuovo e usala',
    back: 'Torna a tutte le categorie', inGeneral: (name) => `${name}, in generale`, everythingIn: (name) => `Tutto in ${name}`,
    addTo: (name) => `Aggiungi a ${name}`, addAlsoTo: (typed, name) => `Nessuna va bene? Aggiungi «${typed}» a ${name}.`,
  },

  categories: {
    title: 'Categorie', lead: (partner) => `Tu e ${partner} usate le stesse, e vedete gli stessi nomi. Aprine una per rinominarla, nasconderla o aggiungere sottocategorie.`,
    invested: 'Investimenti', income: 'Entrate', add: 'Aggiungi una categoria', addIt: 'Aggiungi', addPart: 'Aggiungi una sottocategoria', newIn: (name) => `Nuova in ${name}`,
    about: {
      FLEXIBLE: 'Diverse ogni mese, e decidete voi.', FIXED: 'Tornano da sole, come l’affitto o l’assicurazione.',
      INVESTED: 'Sempre vostri, solo in un’altra forma: ETF, azioni, pilastro 3a. Non è una spesa.', INCOME: 'Soldi che entrano.',
    },
    name: 'Nome', kind: 'Che tipo di costo è?', save: 'Salva', saved: 'Salvato.', added: (name) => `${name}: categoria aggiunta.`,
    partHint: (name) => `Conta in ${name}. La vedi quando apri ${name}.`,
    hide: 'Nascondi', show: 'Mostra di nuovo', hidden: 'Nascosta', wasHidden: (name) => `${name}: categoria nascosta.`, shown: (name) => `${name} è tornata.`,
    hideHint: 'Non viene più proposta, e i movimenti nuovi non ci vanno più. Quelli che contiene restano e contano ancora.',
    partCount: (n) => count(n, 'sottocategoria', 'sottocategorie'), someOf: (n, all) => `${n} di ${all}`, edit: 'Rinomina o nascondi', rename: 'Rinomina',
    parts: 'Sottocategorie', rest: 'Senza sottocategoria', count: (n) => `${n} categorie, le stesse per voi due.`,
  },

  sortAgain: {
    line: (n) => `Ora l’app conosce più negozi. ${rows(n)} ${n === 1 ? 'può' : 'possono'} andare in un posto migliore.`,
    look: 'Vedi dove', title: 'Dove andrebbero',
    lead: (n, open) => `${open === 0 ? 'È stata l’app a metterli dove sono ora.' : open === n ? `${n === 1 ? 'Non ha' : 'Non hanno'} ancora una categoria.` : `${open} di questi non ${open === 1 ? 'ha' : 'hanno'} ancora una categoria. Gli altri li ha assegnati l’app.`} Quello che avete scelto voi resta.`,
    rows, more: (n) => `Altre ${n} categorie`,
    between: 'Cambia anche quello che si conta tra voi.',
    leaves: (names) => `Alcuni movimenti lasciano ${list(names)}, dove avete un limite o un esperimento in corso.`,
    first: 'Alcuni movimenti possono andare in una categoria migliore. Assegnateli prima, poi si può misurare.', toReview: 'Vai a Ordina',
    sort: 'Assegnali', later: 'Non ora', done: 'I movimenti sono assegnati.',
  },

  learned: {
    count: (n) => (n === 1 ? '1 negozio si assegna da solo.' : `${n} negozi si assegnano da soli.`),
    lead: 'I nuovi movimenti di questi negozi si assegnano da soli. Tocca un negozio per cambiare dove va.',
    search: 'Cerca un negozio o una categoria',
    none: (typed) => `Qui non c’è niente per «${typed}».`,
    rows: (n) => (n === 0 ? 'Non ha ancora assegnato niente da solo.' : `Ha assegnato da solo ${count(n, 'movimento', 'movimenti')}.`),
    see: 'Guarda i movimenti',
    goes: 'Va in',
    only: (range) => `Solo per importi: ${range}.`,
    moves: (n) => (n === 0 ? 'D’ora in poi i nuovi movimenti vanno lì.' : `${n === 1 ? 'Si sposta anche il movimento assegnato' : `Si spostano anche i ${n} movimenti assegnati`}. Quello che hai scelto a mano resta.`),
    save: 'Salva',
    saved: (shop, category) => `${shop} ora va in ${category}.`,
    theirs: (partner) => `L’ha deciso ${partner}, quindi può cambiarlo solo ${partner}.`,
  },

  household: {
    title: 'Famiglia', titleFor: (a, b) => `${a} e ${b}`, accounts: 'Conti', yours: 'tuo', ours: 'in comune', through: (d) => (d ? `${until(d)}${dayYear(d)}` : 'ancora niente di importato'), partnerNote: (partner) => `I conti personali di ${partner} non sono elencati qui. Vedi solo i movimenti che ${partner} condivide.`,
    rules: 'Cosa ha imparato l’app', noAccounts: 'Ancora nessun conto. Il primo file che importi ne apre uno.', noRules: 'Ancora niente. Scegli «Sempre» quando assegni un movimento.', ruleRange: (min, max) => (min !== null && max !== null ? `da ${chf(min)} a ${chf(max)}` : max !== null ? `fino a ${chf(max)}` : `da ${chf(min ?? 0)}`), forget: 'Dimentica', ruleBy: (partner) => `di ${partner}`, forgotten: 'Dimenticata. I movimenti già assegnati restano come sono.',
    look: 'Aspetto', themes: { system: 'Come il dispositivo', light: 'Chiaro', dark: 'Scuro' }, privacy: 'Chi vede cosa',
    changePassword: 'Cambia la password', changePasswordBody: 'In tutti gli altri posti la sessione verrà chiusa.', currentPassword: 'Password attuale', newPassword: 'Nuova password', savePassword: 'Salva la nuova password', passwordChanged: 'La tua password è cambiata. In tutti gli altri posti la sessione è chiusa.',
    money: 'I vostri soldi', onlyYou: 'Solo per te',
    signedInAs: (name) => `Accesso come ${name}`,
  },
}
