import type { ChangeReason, Interval, NextAction, Suggestion, Visibility } from '@rappen/core'
import type { Words } from './en.ts'
import { abs, bare, capital, chf, chfExact, count, dates, firstOf, listWith } from './format.ts'

/** One person is "tú", both together are "vosotros". */
export const calendar = dates({
  months: ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'],
  short: ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sept', 'oct', 'nov', 'dic'],
  day: (n, month) => `${n} de ${month}`,
  dayShort: (n, month) => `${n} ${month}`,
  ofYear: ' de ',
})
const { monthName, monthYear, periodName, day, dayYear } = calendar
const list = (items: string[]) => listWith(/^h?i(?!e)/i.test(items.at(-1) ?? '') ? 'e' : 'y')(items)
const rows = (n: number) => count(n, 'movimiento', 'movimientos')
const Month = (month: string) => capital(monthName(month))

const PER: Record<Interval, string> = { monthly: 'al mes', quarterly: 'al trimestre', 'half-yearly': 'al semestre', yearly: 'al año' }
const BILL: Record<Interval, string> = { monthly: 'mensual', quarterly: 'trimestral', 'half-yearly': 'semestral', yearly: 'anual' }

export const t: Words = {
  app: 'Rappenspalter',
  promise: 'Diez minutos al mes, y sabéis qué cambiar.',
  language: { title: 'Idioma', note: (partner) => `Solo para ti. ${partner} tiene el suyo.` },
  nav: { month: 'Mes', review: 'Ordenar', savings: 'Ahorro', bills: 'Facturas', spending: 'Gastos', ahead: 'Futuro', import: 'Importar', safety: 'Seguridad', household: 'Hogar', logout: 'Salir', main: 'Menú principal', skip: 'Ir al contenido' },
  common: {
    importFile: 'Importar un archivo',
    cancel: 'Cancelar', close: 'Cerrar', save: 'Guardar', undo: 'Deshacer', retry: 'Intentar de nuevo', back: 'Atrás', remove: 'Quitar', delete: 'Eliminar', loading: 'Un momento',
    around: (date) => `hacia el ${date}`,
  },

  errors: {
    'login-failed': 'Este correo y esta contraseña no coinciden. Revisa ambos e inténtalo de nuevo.',
    'too-many-attempts': 'Demasiados intentos. Espera un minuto e inténtalo de nuevo.',
    'signed-out': 'Tu sesión ha terminado. Entra para continuar.',
    'not-found': 'Esto ya no está aquí. Vuelve atrás y elige otra cosa.',
    invalid: 'Eso no encaja. Revisa lo que has escrito e inténtalo de nuevo.',
    'file-too-large': 'Es demasiado de una vez: 10 MB por archivo, 40 MB en total. Toma menos archivos o un periodo más corto.',
    'splits-do-not-balance': 'Las partes no suman el importe total.',
    'transfer-is-shared': 'Los traspasos no cuentan en ningún total, así que no hay nada que ocultar.',
    'import-not-ready': 'Falta una respuesta para un archivo. No se ha importado nada.',
    'already-running': 'Ya estáis probando algo en esta categoría. Terminad eso primero.',
    'baseline-too-short': 'Todavía no hay con qué comparar. Importa primero al menos tres meses completos.',
    'not-ready': 'Este paso aún no está abierto. Vuelve a cargar la página para ver dónde estáis.',
    'setup-code-wrong': 'Este no es el código de configuración. Está en los ajustes del servidor, como SETUP_CODE.',
    'phone-code-wrong': 'Este código no coincide. La app muestra uno nuevo cada medio minuto, y un código de recuperación vale una sola vez.',
    'code-wrong': 'Este código ya no vale o tiene un error al escribirlo. Revísalo o pide uno nuevo.',
    'proof-needed': 'Primero confirma que eres tú.',
    'password-wrong': 'Esa no es tu contraseña actual.',
    'password-weak': 'Esta contraseña es demasiado fácil de adivinar. Usa varias palabras que no tengan relación.',
    'password-outdated': 'Para internet, esta contraseña es demasiado fácil de adivinar. Pon una nueva con «¿Has olvidado tu contraseña?».',
    'link-wrong': 'Este enlace ya no vale. Funciona una vez, durante 30 minutos. Pide uno nuevo.',
    'name-taken': 'Aquí ya hay una categoría con este nombre.',
    'email-taken': 'Este correo ya se usa aquí. Elige otro.',
    'balance-changed': 'Lo que hay entre vosotros ha cambiado. No se ha anotado nada. Revisa el nuevo importe.',
    'too-late-to-undo': 'Ya no se puede deshacer: desde entonces se ha introducido algo más.',
    unexpected: 'Algo ha fallado por nuestra parte. No ha cambiado nada. Inténtalo de nuevo.',
    offline: 'La app no llega a su servidor. Comprueba que esté en marcha e inténtalo de nuevo.',
  },
  errorTitle: 'No se ha podido cargar',
  crashed: { title: 'Esta página ha tropezado', body: 'Tus datos están bien. Vuelve a cargar para continuar.', action: 'Volver a cargar' },
  notFound: { title: 'Aquí no hay nada', body: 'Esta dirección no lleva a ninguna parte.', action: 'Ir a tu mes' },

  login: {
    title: 'Qué bien verte.',
    email: 'Correo electrónico', password: 'Contraseña', submit: 'Entrar',
    demo: 'Echa un vistazo', demoBody: 'Lea y Marco son inventados, y su dinero también.',
    openDemo: 'Esta copia es solo tuya y se borra después de un día. Por favor, no importes archivos tuyos.',
    as: (name) => `Continuar como ${name}`, or: 'O con tu contraseña',
    forgot: '¿Has olvidado tu contraseña?',
    stay: 'Mantener la sesión abierta 14 días', stayHint: 'Solo si nadie más usa este ordenador.',
    ended: 'Tu sesión se ha cerrado tras 15 minutos sin actividad.',
    stillThere: '¿Sigues ahí?', stillThereBody: 'En menos de un minuto se cerrará la sesión para que nadie más vea vuestro dinero.', here: 'Aquí estoy',
  },
  secondStep: {
    title: 'Tu móvil como segunda llave', why: 'Esta app está en internet. Por eso, además de la contraseña, pide un código que solo conoce tu móvil.',
    needsApp: 'Necesitas una app de autenticación en el móvil, por ejemplo Google Authenticator, 2FAS o «Contraseñas» en un iPhone.', haveApp: 'Ya la tengo',
    scan: 'Escanea esto con la app:', picture: 'Imagen para la app de autenticación', openHere: 'Abrir en este móvil', orType: 'O escribe esta clave en la app:',
    code: 'Código de la app', codeHint: 'Seis cifras. La app muestra otras nuevas cada medio minuto.', confirm: 'Comprobar el código',
    enterTitle: 'Y ahora el código', enterBody: 'Abre la app de autenticación en tu móvil. Muestra seis cifras para Rappenspalter.',
    useRecovery: 'No tengo mi móvil', useApp: 'Usar la app de todos modos', recoveryCode: 'Código de emergencia', recoveryBody: 'Usa uno de los códigos de emergencia que guardaste. Cada uno sirve una vez.',
    codesTitle: 'Para el día en que no tengas el móvil', codesBody: 'Con uno de estos códigos entras igualmente. Cada uno sirve una vez. Solo se muestran ahora: guárdalos con tus papeles importantes, no en el móvil.',
    copy: 'Copiar', copied: 'Copiado', save: 'Guardar como archivo', kept: 'Los he guardado en un lugar seguro', done: 'Listo',
  },

  reset: {
    forgotTitle: '¿Has olvidado tu contraseña?', forgotBody: 'Te enviamos un enlace para elegir una nueva.', send: 'Enviar el enlace',
    sentTitle: 'Mira en tu buzón', sentBody: 'Si este correo tiene un acceso aquí, el enlace está en camino. Funciona durante 30 minutos. ¿No hay nada? Mira en la carpeta de spam.',
    tooMany: 'Demasiadas peticiones por ahora. Mira en tu buzón, también en el spam: quizá ya haya un enlace. Si no, inténtalo dentro de una hora.',
    noMail: 'Esta app no puede enviar correos. Quien la lleva puede crear un enlace para una contraseña nueva. El README explica cómo.',
    title: 'Elige una contraseña nueva', body: 'Después se cerrarán todas tus sesiones.', another: 'Envíame un enlace nuevo',
    doneTitle: 'Tu contraseña nueva ya vale', doneBody: 'Entra ahora con ella.',
  },

  safety: {
    title: 'Acceso y seguridad', lead: 'Tu contraseña, tu móvil como segunda llave y dónde tienes la sesión abierta.',
    login: 'Cómo entras', codes: 'Códigos de emergencia',
    secondStep: 'Tu móvil como segunda llave', on: 'Está activado: para entrar hacen falta tu contraseña y un código del móvil.',
    offer: '¿Quieres usar tu móvil como segunda llave? Así nadie entra solo con tu contraseña, y configurarlo lleva un minuto.',
    codesLeft: (n) => (n === 1 ? 'Queda un código de emergencia.' : `Quedan ${n} códigos de emergencia.`),
    setUp: 'Configurar', newPhone: 'Usar otro móvil', newCodes: 'Crear códigos de emergencia nuevos', turnOff: 'Desactivar', offBody: 'Después bastará con tu contraseña para entrar.',
    prove: 'Primero demuestra que eres tú.', oldCodes: 'El servidor tiene un secreto nuevo. Crea códigos de emergencia nuevos: los antiguos dejarán de servir.', codeOrRecovery: 'Código de la app o código de emergencia',
    devices: 'Dónde tienes la sesión abierta', here: 'aquí', since: (at, address) => `desde el ${at}, dirección ${address}`,
    lastUsed: (at, from) => `último uso ${at}, desde ${from}`, end: 'Cerrar', endOne: (device) => `Cerrar la sesión en ${device}`, ended: 'Esa sesión se ha cerrado.', devicesNote: '«Salir» en el menú las cierra todas a la vez.',
    backups: 'Copias de seguridad', lastBackup: (at) => `La última correcta es del ${at}. Se hace una cada día.`, noBackup: 'Todavía no hay ninguna. La primera se hace justo después de arrancar.', backupLate: 'Hace más de un día que no hay una copia correcta. Quien lleva el servidor debería mirarlo.',
    events: 'Qué ha pasado', noEvents: 'Aún nada.', more: (n) => `Mostrar ${n} más`, eventsNote: 'Solo lo ves tú. Se borra a más tardar a los 90 días. ¿Hay algo que no reconoces? Cambia tu contraseña.',
    kinds: { login: 'Entrada', 'wrong-password': 'Contraseña equivocada', 'wrong-code': 'Código equivocado', 'password-only': 'Contraseña correcta, pero faltaba el código', 'password-outdated': 'Contraseña correcta, pero demasiado fácil para un servidor', 'recovery-code': 'Código de emergencia usado', 'password-changed': 'Contraseña cambiada', 'reset-asked': 'Enlace para una contraseña nueva enviado', 'password-reset': 'Contraseña nueva elegida con el enlace', 'second-step-on': 'Móvil configurado como segunda llave', 'second-step-off': 'Segunda llave desactivada', 'new-codes': 'Códigos de emergencia nuevos', invited: 'Código creado para la otra persona', 'invite-withdrawn': 'Código retirado', 'partner-joined': 'La otra persona ha entrado', 'session-moved': 'Una sesión ha llegado desde otro navegador', 'session-ended': 'Otra sesión cerrada', 'logged-out': 'Todas las sesiones cerradas' },
  },

  setup: {
    title: 'Configuración', leave: 'Terminar más tarde', next: 'Siguiente', later: 'Lo haré más tarde', goOn: 'Seguir sin otro archivo', again: 'Repetir la configuración',
    steps: { you: 'Tú', partner: 'Pareja', accounts: 'Cuentas', settings: 'Ajustes', import: 'Primer archivo', salary: 'Sueldo', ready: 'Listo' },
    stepOf: (n, all, name) => `Paso ${n} de ${all}: ${name}`,
    youTitle: 'Te damos la bienvenida. ¿Quién eres?', youBody: 'Se tarda unos cinco minutos. Todo se queda en este ordenador.', youBodyServer: 'Se tarda unos cinco minutos. Todo se queda en este servidor.', setupCode: 'Código de configuración', setupCodeHint: 'Está en los ajustes de este servidor, como SETUP_CODE.',
    yourName: 'Tu nombre', emailHint: 'Solo para entrar. Nunca se envía nada allí.', emailHintMail: 'Para entrar y para correos sobre tu acceso. Nunca nada sobre dinero.',
    passwordHint: (n) => `Al menos ${n} caracteres.`, showPassword: 'Mostrar la contraseña',
    noReset: 'Guárdala en un lugar seguro. Si la olvidas, solo puede ayudarte quien lleva esta app.', passwordIdea: 'Lo mejor son varias palabras que no tengan relación.',
    partnerTitle: '¿Con quién compartes tu dinero?', partnerBody: 'Por ahora basta con un nombre. Esa persona elegirá después su propia contraseña, y tú nunca la verás.', partnerName: 'Su nombre',
    accountsTitle: '¿Qué cuentas usáis?', accountsBody: (partner) => `Añade las que quieras importar: la cuenta común, la tuya, tu tarjeta de crédito. ${partner} añadirá las suyas.`,
    iban: 'IBAN (opcional)', ibanHint: 'Con él, la app reconoce sola los archivos de esta cuenta.', ibanWrong: 'Este IBAN está incompleto o tiene un error al escribirlo.',
    another: 'Añadir otra cuenta', removeOne: (name) => `Quitar ${name}`, removed: (name) => `${name}: cuenta quitada.`,
    settingsTitle: (partner) => `Lo que ve ${partner}`, settingsBody: (partner) => `Las cuentas comunes siempre las veis tú y ${partner}. Los movimientos de tus propias cuentas también empiezan compartidos, y tú decides en cada uno qué ve ${partner}.`,
    settingsHow: 'Para cambiarlo, abre un movimiento y elige un nivel. Puedes hacerlo en cualquier momento.',
    importTitle: 'Tu primer archivo del banco',
    importHow: ['Entra en tu banca electrónica y busca «Exportar» o «Descargar» cerca de tus movimientos.', 'Elige camt.053 si tu banco lo ofrece; si no, CSV.', 'Toma los últimos doce meses si puedes. Tres bastan para empezar, y con más la app encuentra también las facturas anuales.'],
    salaryTitle: '¿Cuánto ganas?', salaryBody: (partner) => `Así la app predice vuestros próximos 12 meses. Los encuentras en Futuro y allí puedes cambiarlo todo en cualquier momento. ${partner} también ve estas cifras y puede añadir su propio sueldo.`,
    readyTitle: (name) => `Todo listo, ${name}.`, readyBody: 'A partir de ahora son diez minutos, una vez al mes.', finish: 'Ir a tu mes',
    routine: [['Importar', 'Cada uno carga los últimos archivos del banco. Lo que ya está aquí nunca se añade dos veces.'], ['Ordenar', 'Clasificad los pocos comercios que la app aún no conoce. Los recordará.'], ['Balance', 'Decid qué ha valido la pena, mirad las respuestas y elegid un objetivo.']],
    inviteTitle: (partner) => `Que entre ${partner}`, inviteBody: (partner) => `${partner} necesita un código una sola vez, para elegir su propia contraseña.`,
    openCode: (partner, until) => `Hay un código para ${partner} sin usar, válido hasta el ${until}. Por seguridad solo se muestra una vez.`, withdraw: 'Retirarlo', withdrawn: 'El código ya no vale.', newCode: 'Crear un código nuevo',
    makeCode: (partner) => `Crear un código para ${partner}`, codeHowServer: (partner, days) => `Dáselo a ${partner} en persona o por teléfono. En la página de entrada se accede con «Tengo un código». Sirve una vez, durante ${days} días. Un código nuevo lo sustituye.`,
    codeHow: (partner, days) => `Apúntalo para ${partner}. En la página de entrada de este ordenador se accede con «Tengo un código». Sirve una vez, durante ${days} días. Un código nuevo lo sustituye.`,
    handOver: (partner) => `${partner} ya está aquí`,
    haveCode: 'Tengo un código', joinTitle: 'Qué bien que estés aquí.', joinBody: 'Elige tu propia contraseña. Nadie más la sabrá.', code: 'Código', join: 'Unirme', toLogin: 'Ir a la entrada',
  },

  year: {
    title: 'Resumen del año', link: (year) => `Todo ${year}`, go: (year) => `Ir a ${year}`, keys: 'Las flechas izquierda y derecha cambian de año.',
    kept: 'Os quedaron', keptTail: (year, soFar) => `${soFar ? 'hasta ahora ' : ''}en ${year}.`,
    short: (soFar) => (soFar ? 'Habéis gastado' : 'Gastasteis'), shortTail: (year, soFar) => `más de lo que entró, ${soFar ? 'hasta ahora ' : ''}en ${year}.`,
    counted: (months) => (months === 1 ? 'De un mes terminado.' : `De ${months} meses terminados.`),
    months: 'Mes a mes',
    compared: (months, before) => `Comparado con ${before}, en los ${months} meses que tienen los dos años`,
    nothingToCompare: 'Todavía no hay nada que comparar: hacen falta tres meses que tengan los dos años.',
    unsorted: (amount) => `${chf(amount)} de los meses comparados aún no están en ninguna categoría, así que esto todavía puede cambiar.`,
    nothingChanged: (before) => `Comparado con ${before}, poco ha cambiado.`,
    was: (actual, before, prior) => `${chf(actual)}, en ${before} fueron ${chf(prior)}`,
    worth: 'Lo que mereció la pena', worthAside: 'Tiendas que habéis valorado en común', worthNone: 'En los balances de este año ninguna tienda tiene suficientes respuestas de ambas personas.',
    saved: 'Lo que habéis ahorrado', cameIn: 'Entró', wentOut: 'Gastado', stayed: 'Quedó', missing: 'Faltó',
    proven: (amount, year) => `Los experimentos que terminaron en ${year} han demostrado un ahorro de ${chf(amount)}. Es lo que se ha gastado de menos, no es dinero extra.`,
    provenNone: (year) => `Ningún experimento que terminara en ${year} ha demostrado un ahorro.`,
    tagsAside: 'Gastos compartidos',
    empty: { title: 'Todavía no hay un año que repasar', body: 'Importad un archivo del banco. En cuanto termine un mes, aquí aparece el año.' },
  },
  overview: {
    kept: 'Os quedaron', short: 'Os faltaron', keptSoFar: 'Hasta ahora os quedan', shortSoFar: 'Hasta ahora os faltan',
    inMonth: (month, difference) => {
      const place = `en ${monthName(month)}`
      if (difference === null) return `${place}.`
      if (Math.abs(difference) < 2000) return `${place}, más o menos como siempre.`
      return `${place}, ${abs(difference)} ${difference > 0 ? 'más' : 'menos'} de lo habitual.`
    },
    soFar: (month) => `en ${monthName(month)}. El mes aún no ha terminado.`,
    mayHide: 'Puede que no incluya los gastos ocultos.',
    previous: (month) => `Ir a ${monthYear(month)}`, next: (month) => `Ir a ${monthYear(month)}`,
    keys: 'Con las flechas izquierda y derecha pasas de un mes a otro.',
    chartTitle: 'Lo que queda, mes a mes',
    square: (amount) => `Un cuadrado son ${chf(amount)}.`,
    usual: (amount) => `La línea discontinua muestra lo habitual: ${chf(amount)}.`,
    chartText: (months) => `Lo que queda cada mes. ${months.map((m) => `${capital(monthYear(m.month))}: ${chf(m.kept)}`).join('. ')}.`,
    spent: 'En qué se fue', spentTotal: (amount) => `${chf(amount)} gastados`,
    fixed: 'Fijos', flexible: 'Flexibles', unsorted: 'Aún sin clasificar', private: 'Privados',
    goal: 'Vuestro objetivo de este mes',
    invested: (invested, kept) => (invested < 0 ? `${abs(invested)} vienen de vuestras inversiones. Eso no es un ingreso.` : invested <= kept ? `De eso, ${chf(invested)} están invertidos.` : `${chf(invested)} han ido a inversiones. Eso no es un gasto.`),
    double: {
      title: '¿Se ha cobrado dos veces?', lead: 'Mismo comercio, mismo importe, en tres días. Dos billetes para dos personas se ven igual.',
      row: (amount, first, second) => `${chfExact(amount)} ${first === second ? `dos veces el ${day(first)}` : `el ${first.slice(0, 7) === second.slice(0, 7) ? Number(first.slice(8)) : day(first)} y el ${day(second)}`}`,
      fine: 'Los dos son correctos', claim: 'Pedir la devolución', waiting: (amount) => `Os van a devolver ${chfExact(amount)}. Esto desaparece cuando se importe la devolución.`, settled: 'Está resuelto',
      saidFine: 'Bien. Se quedan los dos cobros.', saidClaimed: (name) => `Apuntado. Escribe a ${name}, y esto se queda aquí hasta que llegue la devolución.`,
    },
    changed: 'Qué ha cambiado', nothingChanged: 'Nada llama la atención. Un mes como los demás.',
    tooEarly: 'Después de tres meses hay suficiente para comparar.',
    usualTick: 'Importe habitual',
    allRows: 'Todos los movimientos de este mes',
    more: (n) => `Mostrar ${n} más pequeños`, fewer: 'Mostrar menos',
    privateOpen: (mine, partner) =>
      mine === 0
        ? `Cuando terminéis el balance, puede que se añada a este mes un total privado de ${partner}.`
        : `Tus gastos privados son ${chf(mine)}. ${partner} verá solo esa cifra cuando terminéis el balance.`,
    privateClosed: (mine, partner, name) =>
      mine === 0 && partner === 0
        ? 'Nadie ha tenido gastos privados.'
        : `Los gastos privados están en los totales: ${[...(mine ? [`${chf(mine)} tuyos`] : []), ...(partner ? [`${chf(partner)} de ${name}`] : [])].join(' y ')}.`,
    empty: { title: 'Empieza con un archivo del banco', body: 'Suelta aquí una exportación de tu banco, y aparece tu primer mes.' },
  },
  change: {
    amount: (difference) => `${abs(difference)} ${difference > 0 ? 'más' : 'menos'}`,
    reason: (r: ChangeReason): string => {
      switch (r.type) {
        case 'new-merchant': return `${r.merchantName} es nuevo este mes: ${chf(r.amount)}.`
        case 'merchant-more': return `Sobre todo ${r.merchantName}, ${chf(r.amount)} más de lo habitual.`
        case 'merchant-less': return `Sobre todo ${r.merchantName}, ${chf(r.amount)} menos de lo habitual.`
        case 'merchant-gone': return `Nada de ${r.merchantName} este mes.`
        case 'more-often': return r.count > r.usualCount ? `${count(r.count, 'compra', 'compras')} en vez de las ${r.usualCount} habituales.` : 'Tantas compras como siempre, pero más grandes.'
        case 'less-often': return r.count < r.usualCount ? `${count(r.count, 'compra', 'compras')} en vez de las ${r.usualCount} habituales.` : 'Tantas compras como siempre, pero más pequeñas.'
        case 'irregular-bill': return `Ha llegado la factura ${BILL[r.interval]} de ${r.merchantName}: ${chf(r.amount)}.`
        case 'refund': return `${r.merchantName} ha devuelto ${chf(r.amount)}.`
      }
    },
  },
  action: {
    text: (a: NextAction, partner: string): string => {
      switch (a.type) {
        case 'import': return `Faltan los archivos de ${monthName(a.month)}.`
        case 'review': return `${rows(a.count)} ${a.count === 1 ? 'necesita' : 'necesitan'} un vistazo.`
        case 'check-in': return a.partnerDone ? `${partner} ha terminado de valorar. Tu parte lleva unos diez minutos.` : `${Month(a.month)} ha terminado. Repasadlo en unos diez minutos.`
        case 'waiting': return `Tu parte de ${monthName(a.month)} está hecha. Ahora le toca a ${partner}.`
        case 'contract': return `Decidid sobre ${a.name} antes del ${day(a.cancelBy)}.`
        case 'suggestion': return a.rise ? `${a.rise.category}: ${chf(a.rise.above)} más de lo habitual en ${monthName(a.rise.month)}. Hay una idea para eso.` : `Hay una idea que podría ahorrar ${chf(a.yearly)} al año.`
        case 'none': return 'Nada que hacer. Hasta el mes que viene.'
      }
    },
    button: (a: NextAction): string => {
      switch (a.type) {
        case 'import': return 'Importar archivos'
        case 'review': return 'Ordenar ahora'
        case 'check-in': return `${a.started ? 'Seguir con' : 'Empezar'} el balance de ${monthName(a.month)}`
        case 'waiting': return ''
        case 'contract': return 'Ver los contratos'
        case 'suggestion': return 'Ver la idea'
        case 'none': return ''
      }
    },
  },

  rows: {
    title: 'Movimientos', titleIn: (category, period) => (period ? `${category} en ${periodName(period)}` : category),
    search: 'Búsqueda', searchHint: 'Comercio o texto', month: 'Mes o año', category: 'Categoría', allMonths: 'Todos', wholeYear: (year) => `Todo ${year}`, allCategories: 'Todas las categorías',
    summary: (n, total, isOneThing) => `${rows(n)}, ${chfExact(total)}${isOneThing ? '' : ' sin traspasos'}`, page: (from, to) => `Del ${from} al ${to}`,
    save: 'Guardar como CSV', saveHint: 'Para una hoja de cálculo o la declaración de impuestos. Contiene exactamente estos movimientos, también los que solo ves tú.',
    unsorted: 'Aún sin clasificar',
    show: 'Mostrar', types: { spending: 'Gastos', income: 'Ingresos', all: 'Todo' }, where: 'En qué se fue',
    filters: 'Filtros', moreFilters: 'Más filtros', fewerFilters: 'Menos filtros', clear: 'Borrar todos los filtros', remove: (what) => `Quitar el filtro: ${what}`,
    from: 'Desde el día', to: 'Hasta el día', min: 'Al menos', max: 'Como máximo', account: 'Cuenta', allAccounts: 'Todas las cuentas', sharedBy: (partner) => `Compartidos por ${partner}`,
    order: 'Orden', newest: 'Primero los más recientes', largest: 'Primero los más grandes',
    anyTag: 'Todas las etiquetas',
    chips: { tag: (name) => `etiqueta ${name}`, from: (d) => `desde el ${d}`, to: (d) => `hasta el ${d}`, min: (amount) => `al menos ${amount}`, max: (amount) => `como máximo ${amount}` },
    type: { transfer: 'Traspaso', 'card-bill': 'Factura de la tarjeta, las compras figuran una por una', 'missing-card': 'Tarjeta, faltan los detalles' },
    split: (n) => `Dividido en ${n}`,
    more: '100 movimientos siguientes', newer: '100 movimientos anteriores',
    empty: { title: 'Ningún movimiento coincide', body: 'Prueba otro mes o borra la búsqueda.', action: 'Borrar todo' },
  },
  trends: {
    see: (month) => `Ver ${monthName(month)}`, whatIn: (month) => `¿Qué hubo en ${monthName(month)}?`, calm: (n) => `Mostrar ${n} que siguen igual`,
    title: 'Evolución', lead: 'Cómo se ha movido vuestro dinero, en meses terminados.', link: 'Ver toda la evolución', over: 'En el tiempo',
    period: 'Periodo', months: (n) => `${n} meses`, missing: 'Falta un archivo de este mes', open: (month) => `Abrir ${monthName(month)}`,
    in: 'Entró', out: 'Salió', kept: 'Quedó', balance: 'En vuestras cuentas',
    flow: 'Lo que entra y lo que sale', flowHint: 'La columna muestra lo que salió, la línea de encima lo que entró. El hueco entre las dos es lo que quedó.',
    categories: 'Categoría por categoría', categoriesHint: 'En verde, los últimos tres meses. Debajo veis la diferencia con los meses anteriores. Cada gráfico tiene su propia escala.',
    order: 'Orden', largest: 'Mayores primero', changed: 'Más cambios', all: 'Todas las categorías',
    average: (amount) => `${chf(amount)} al mes`, averageTail: 'al mes de media', total: (amount, n) => `${chf(amount)} en ${count(n, 'mes', 'meses')}`,
    change: (by) => `${abs(by)} al mes ${by > 0 ? 'más' : 'menos'} que antes`, same: 'Más o menos como antes', tooEarly: 'Demasiado pronto para comparar',
    monthly: 'Mes a mes', spent: 'Gastado', compare: 'Comparar con el año anterior', yearBefore: 'Año anterior', usual: (amount) => `La línea discontinua muestra un mes habitual: ${chf(amount)}.`,
    shops: 'Dónde lo gastasteis', purchases: (n, each) => `${count(n, 'compra', 'compras')}${n > 1 ? `, unos ${chf(each)} cada una` : ''}`, allRows: 'Todos los movimientos',
    table: 'Mostrar como tabla', hideTable: 'Ocultar la tabla',
    empty: { title: 'Todavía no hay ningún mes terminado', body: 'Importad un archivo del banco. Cuando termine un mes, aquí veréis cómo evoluciona todo.' },
  },
  tags: {
    title: 'Etiquetas', one: 'Etiqueta', gone: 'Etiqueta eliminada', all: 'Lista', lead: 'Nombres para lo que va junto, como unas vacaciones. Cada uno suma lo que costó.',
    new: 'Nueva etiqueta', createIt: 'Crear etiqueta', name: 'Nombre', shared: (partner) => `El nombre lo veis tanto tú como ${partner}.`, taken: 'Ya hay una etiqueta con este nombre.',
    search: 'Buscar una etiqueta', none: (typed) => `Ninguna etiqueta se llama «${typed}».`, showAll: (n) => `Ver las ${n}`,
    empty: { title: 'Todavía no hay etiquetas', body: 'Después de unas vacaciones, poned nombre a esos días, por ejemplo Italia, y mirad cuánto costó todo.' },
    unused: 'Todavía sin nada', rows: (n) => rows(n),
    days: (from, to) => (from === to ? dayYear(from) : `Del ${firstOf(from, to, calendar)} al ${dayYear(to)}`),
    add: 'Añadir gastos', nothingYet: 'Todavía no hay nada. Añade los gastos de los días en cuestión.',
    period: {
      from: 'Primer día', to: 'Último día', pick: 'Elige el primer y el último día. Verás lo que se gastó y eliges lo que entra.', backwards: 'El último día es anterior al primero.',
      nothing: 'En estos días no hay gastos que falten todavía.', more: 'Aquí solo están los 500 más recientes. Elige un periodo más corto para verlo todo.',
      tickAll: 'Marcar todo', tickNone: 'No marcar nada', anyway: 'Habrían llegado igual', anywayHint: 'Gastos fijos, como el alquiler. Marca lo que corresponda.',
      add: 'Añadir', added: (n) => `${count(n, 'movimiento añadido', 'movimientos añadidos')}.`,
    },
    allOf: (name) => `Todo de ${name}`, toAll: 'Todas las etiquetas',
    rename: 'Cambiar nombre', renamed: 'Nombre cambiado.', deleteAsk: (name) => `¿Eliminar ${name}?`, deleteBody: 'Los movimientos se quedan como están. Solo desaparece la etiqueta.', deleted: (name) => `${name} se ha eliminado.`,
    addOne: 'Añadir una etiqueta', findOrName: 'Busca o pon un nombre nuevo', create: (name) => `Añadir «${name}»`, remove: (name) => `Quitar la etiqueta ${name}`,
    added: (name) => `Añadido a ${name}.`, removed: (name) => `Quitado de ${name}.`, onThis: 'Este movimiento ya la tiene.',
  },

  limits: {
    set: 'Poner límites', title: 'Límites', lead: 'Un importe al mes para los gastos flexibles, el mismo para ambas personas. Los gastos privados no cuentan. Un campo vacío quiere decir sin límite.',
    usual: (amount) => `Lo habitual: ${chf(amount)}`, bad: 'Escribe un importe o deja el campo vacío.', saved: 'Límites guardados.',
    of: (name, spent, limit) => `${name}: ${chf(spent)} de ${chf(limit)}`,
    over: (name, amount) => `${name}: ${amount} por encima del límite`,
  },
  shared: {
    title: 'Entre vosotros', offTitle: 'Repartid lo que pagáis en común',
    offBody: 'Elegid cómo repartir, y la app suma lo que cada persona ha pagado para ambas personas. Después, una frase dice quién da cuánto a quién para quedar en paz.', choose: 'Elegir cómo repartir',
    theyOwe: (name) => `${name} te debe`, youOwe: (name) => `Debes a ${name}`, even: 'Estáis en paz', settle: 'Saldado', iPaid: (name) => `He pagado a ${name}`, theyPaid: (name) => `${name} me ha pagado`,
    stillTheirs: 'Te queda por recibir', stillMine: 'Te queda por pagar',
    howMuch: (amount) => `Cómo se llega a ${chf(amount)}`, ofShared: 'Lo que era para los dos, después de repartirlo', ofOnly: 'Lo que era solo para la otra persona', ofSettled: 'Ya devuelto',
    paid: 'Lo que habéis pagado en común', you: 'Tú', joint: 'Cuenta común', none: (day) => `Todavía no hay nada que contar. Aquí aparece lo que paguéis en común desde el ${day}.`,
    notIn: 'Los movimientos privados no están, ni lo que alguien paga solo para sí. La cuenta común cuenta como pagada por ambas personas, así que entre vosotros no cambia nada.',
    settled: 'Saldado hasta ahora', paidYou: (name, amount) => `${name} te ha pagado ${chfExact(amount)}`, youPaid: (name, amount) => `Has pagado ${chfExact(amount)} a ${name}`,
    removeFrom: (day, amount) => `Quitar los ${chfExact(amount)} saldados el ${day}`, removed: 'Quitado.', noted: 'Anotado.',
    how: 'Cómo repartís', half: (day) => `A medias, desde el ${day}.`, bySalary: (day, mine, name, theirs) => `Según el sueldo desde el ${day}: tú ${mine} %, ${name} ${theirs} %.`,
    since: (day) => `Se cuenta desde el ${day}.`, change: 'Cambiar', changeHow: 'Cambiar cómo repartís',
    own: 'Cada cual paga lo suyo', ownNone: 'Nada. Se cuenta todo lo que gastáis.', ownChange: 'Cambiar lo que paga cada cual',
    ownLead: 'Lo que marques no se reparte: cada cual paga lo suyo. Vale para todos los días, también los pasados.',
    ownFold: (n) => `Cada cual paga lo suyo: ${n === 0 ? 'nada' : count(n, 'categoría', 'categorías')}`,
    first: '¿Cómo queréis repartir?', both: 'Lo podéis ver y cambiar en común.', way: 'Cómo', halfName: 'A medias', halfNote: 'Cada persona asume la mitad.',
    salaryName: 'Según el sueldo', salaryNote: (mine, name, theirs) => `Tú ${mine} %, ${name} ${theirs} %, según los sueldos de Futuro.`,
    salaryMissing: 'Para esto hacen falta los dos sueldos en Futuro.', toAhead: 'Introducir sueldos',
    from: 'Desde qué día', fromFirst: 'Lo pagado antes de este día no cuenta.', fromLater: 'Lo pagado antes de este día se queda contado como está.',
    raise: (old, now, day) => old === null ? `Al guardar, tu parte es del ${now} % desde el ${day}.` : `Al guardar, tu parte pasa del ${old} % al ${now} % desde el ${day}.`,
    again: (day) => `Desde el ${day} se vuelve a contar todo de esta forma.`, badDay: 'Elige un día hasta hoy.', saved: 'Guardado.',
    changedMeanwhile: (isEven) => `Lo que hay entre vosotros ha cambiado desde que se abrió esta ventana. ${isEven ? 'Ahora estáis en paz.' : 'Este es el nuevo importe.'}`,
    settleLead: 'Cuando el dinero haya cambiado de manos, anótalo aquí. La app no paga nada.',
    amountFrom: (name) => `Lo que ${name} te ha pagado`, amountTo: (name) => `Lo que has pagado a ${name}`, day: 'Qué día',
    badAmount: 'Introduce un importe, por ejemplo 240.', badSettled: (day) => `Elige un día desde el ${day} hasta hoy.`,
    stop: 'Dejar de repartir gastos', stopAsk: '¿Dejar de repartir gastos?', stopBody: 'Para ambas personas se borran la forma de repartir, lo que paga cada cual y lo saldado. Vuestros movimientos se quedan, y también para quién eran.',
    stopIt: 'Dejar de repartir', stopped: 'Ya no repartís gastos.',
    whoFor: '¿Para quién es?', forBoth: 'Para ambas personas', onlyMe: 'Solo para mí', onlyThem: (name) => `Solo para ${name}`,
  },

  row: {
    category: 'Categoría', split: 'Dividir este movimiento', splitEdit: 'Cambiar la división', privacy: 'Quién lo ve',
    bankText: 'Del banco', account: 'Cuenta', date: 'Fecha',
    all: (n, name) => `Los ${n} de ${name}`, onlyRowChanged: 'Solo ha cambiado este movimiento.',
    onlyThis: 'Solo este', always: (name) => `Siempre para ${name}`,
    ask: (name, category) => `${name} va a ${category}. ¿Solo este movimiento o cada vez?`,
    affected: (n) => (n === 0 ? 'Los movimientos anteriores no cambian. Los nuevos se clasificarán solos.' : `${count(n, 'movimiento anterior cambiará', 'movimientos anteriores cambiarán')} también. Los nuevos se clasificarán solos.`),
    amounts: 'Solo para importes parecidos', amountsHint: (from, to) => `de ${chf(from)} a ${chf(to)}`,
    changed: (n, category) => (n === 1 ? `Movido a ${category}.` : `${n} movimientos movidos a ${category}.`),
    notCardBill: 'No es una factura de la tarjeta', paysCard: 'Paga una tarjeta de crédito', paysCardDone: 'Marcado como factura de la tarjeta. Ahora solo lo ves tú.',
    markTransfer: 'Es un traspaso', notTransfer: 'No es un traspaso',
    transferNote: 'Dinero entre vuestras propias cuentas. No cuenta ni como ingreso ni como gasto.',
    cardNote: 'Esta factura paga compras que ya figuran una por una, así que no se cuenta otra vez.',
    missingCardNote: 'La tarjeta de esta factura nunca se ha importado. Hasta entonces, la factura cuenta como gasto.',
    shared: 'Está en una cuenta común, así que lo podéis ver.',
    theirs: (name) => `Solo ${name} puede cambiar quién ve este movimiento.`,
    marked: 'Marcado como traspaso.', unmarked: 'Vuelve a ser un movimiento normal.',
  },
  privacy: {
    level: { SHARED: 'Compartido', TOTAL_ONLY: 'Solo total', HIDDEN: 'Oculto' },
    explain: (level: Visibility, partner) =>
      level === 'SHARED' ? `${partner} lo ve todo.` : level === 'TOTAL_ONLY' ? `${partner} ve un único total privado del mes, después del balance.` : `${partner} no ve nada.`,
    done: (level, partner) => (level === 'SHARED' ? `${partner} vuelve a verlo.` : level === 'TOTAL_ONLY' ? 'Solo el importe se suma a tu total privado.' : `Oculto para ${partner}.`),
    mark: { TOTAL_ONLY: 'Solo total', HIDDEN: 'Oculto, solo lo ves tú' },
  },
  split: {
    title: (name) => `Dividir ${name}`, part: (n) => `Parte ${n}`, amount: 'Importe', category: 'Categoría',
    rest: 'El resto', restHint: 'El resto toma lo que queda, así siempre cuadra.', add: 'Añadir una parte', removePart: (n) => `Quitar la parte ${n}`,
    tooMuch: (over) => `Sobran ${chfExact(over)}. Reduce una parte.`, pick: 'Elegir una categoría', save: 'Guardar la división', saved: 'División guardada.',
    of: (total) => `de ${chfExact(total)}`, unreadable: 'Escribe un importe como 12.50.',
  },

  import: {
    title: 'Importar', lead: 'Exporta un archivo de tu banco y suéltalo en cualquier parte de esta página.', leadTouch: 'Exporta un archivo de tu banco y elígelo aquí.',
    formats: 'camt.053 (XML) o CSV, hasta 10 MB cada uno. Los archivos se leen, nunca se guardan.',
    choose: 'Elegir archivos', another: 'Añadir otro archivo', drop: 'Suéltalos. El resto ocurre aquí.', reading: 'Leyendo tus archivos',
    fileReady: (n, fresh) => (fresh === 0 ? (n === 1 ? 'El movimiento ya está aquí.' : `Los ${n} movimientos ya están aquí.`) : fresh === n ? `${rows(n)}, ${n === 1 ? 'nuevo' : 'todos nuevos'}.` : `${rows(n)}, ${count(fresh, 'nuevo', 'nuevos')}.`),
    period: (from, to) => `del ${from.slice(0, 4) === to.slice(0, 4) ? day(from) : dayYear(from)} al ${dayYear(to)}`,
    skipped: (n) => `${count(n, 'línea omitida', 'líneas omitidas')}: pendiente, o sin fecha ni importe.`,
    foreign: (n) => `${count(n, 'movimiento en otra moneda omitido', 'movimientos en otra moneda omitidos')}. Aquí no hay un tipo de cambio para sumarlos.`,
    seen: 'Ya has importado exactamente este archivo.',
    whichAccount: '¿De qué cuenta es este archivo?', newAccount: 'Una cuenta nueva', accountName: 'Nombre', accountKind: 'Tipo', accountOwner: '¿De quién es?',
    chooseKind: 'Elige una respuesta.',
    kinds: { BANK: 'Cuenta bancaria', CARD: 'Tarjeta de crédito', SAVINGS: 'Cuenta de ahorro' }, owners: { me: 'Solo mía', both: 'En común' }, createAccount: 'Añadir la cuenta',
    accountExists: 'No se ha podido añadir esta cuenta. Revisa el nombre e inténtalo de nuevo.',
    removeFile: (name) => `Omitir ${name}`,
    problems: {
      'unsafe-xml': 'Este archivo contiene instrucciones que ningún extracto necesita, así que no se ha abierto. Descárgalo otra vez de tu banco.',
      'broken-xml': 'Este archivo está dañado. Descárgalo otra vez de tu banco.',
      'not-camt053': 'Es XML, pero no un extracto camt.053. Busca «camt.053» en las opciones de exportación de tu banco.',
      'no-rows': 'No se han encontrado movimientos. Revisa las columnas o exporta un periodo más largo.',
      'too-large': 'Este archivo supera los 10 MB. Exporta un periodo más corto.',
      'unknown-format': 'No es ni camt.053 ni CSV. Elige uno de estos formatos en la exportación de tu banco.',
      'iban-mismatch': 'Este extracto es de otra cuenta. Elige la correcta o añádela.',
    },
    preview: 'Qué va a pasar',
    counts: {
      fresh: ['movimiento nuevo', 'movimientos nuevos'], known: ['ya está aquí, se queda igual', 'ya están aquí, se quedan igual'],
      transfers: ['traspaso o factura de la tarjeta', 'traspasos y facturas de la tarjeta'], sorted: ['clasificado para ti', 'clasificados para ti'], review: ['necesita un vistazo', 'necesitan un vistazo'],
    },
    button: (n) => `Importar ${rows(n)}`, nothing: 'No hay nada nuevo en estos archivos.', nothingAction: 'Volver a tu mes',
    waiting: 'Responde primero a la pregunta de arriba.',
    done: (n) => `${count(n, 'movimiento importado', 'movimientos importados')}.`, doneSorted: (sorted, transfers) => `${count(sorted, 'clasificado solo', 'clasificados solos')}${transfers ? `, ${count(transfers, 'traspaso encontrado', 'traspasos encontrados')}` : ''}.`,
    toReview: (n) => `Ordenar ${rows(n)}`, allSorted: 'Todo está clasificado.', toMonth: (month) => `Ver ${monthName(month)}`, undo: 'Deshacer esta importación', undone: 'Importación deshecha. Todo está como antes.',
    history: 'Importaciones anteriores', historyRow: (fresh, account) => (fresh ? `${rows(fresh)} en ${account}` : `Nada nuevo para ${account}`), wasUndone: 'Deshecha',
    undoOne: (name) => `Deshacer la importación de ${name}`,
    confirmTitle: '¿Deshacer esta importación?', confirmBody: (n) => `${count(n, 'movimiento desaparecerá', 'movimientos desaparecerán')}, con todo lo que hayas clasificado y dividido en ellos. Si un archivo posterior contenía los mismos movimientos, impórtalo otra vez para recuperarlos.`, confirm: 'Deshacer la importación',
  },
  mapping: {
    purchases: '¿Son compras?', purchasesLead: 'Casi todos los importes de este archivo son ingresos.', purchasesYes: 'Sí, las pagué', purchasesNo: 'No, lo recibí', paid: 'pagado', received: 'recibido',
    title: '¿Se ve bien?', lead: 'Estos son los primeros movimientos de tu archivo. Solo lo revisas una vez por cuenta.',
    titleOpen: 'Este archivo necesita un poco de ayuda', leadOpen: 'Responde abajo a lo que falta. Solo lo haces una vez por cuenta.',
    fix: 'Algo no está bien', leftOut: 'Todas las demás columnas del archivo se omiten. No hace falta más.',
    date: '¿Qué fecha cuenta?', dateHint: 'La fecha contable, si hay varias.',
    name: '¿Dónde está el comercio o la persona?', nameHint: 'Los movimientos se clasifican por este nombre.',
    details: '¿Qué más quieres guardar?', detailsHint: 'Podrás leerlo y buscarlo más tarde. Nunca cambia el nombre.',
    money: '¿Cómo muestra el archivo los importes?', oneColumn: 'Una columna', twoColumns: 'Salidas y entradas aparte', amount: 'Importe', out: 'Salidas', in: 'Entradas',
    choose: 'Elige', absent: 'No está en este archivo', example: (name, example) => (example ? `${name}: ${example}` : `${name} (vacío)`),
    more: 'Ajustes del archivo', currency: 'Moneda', reference: 'Referencia bancaria', referenceHint: 'Ayuda a reconocer los movimientos que ya están aquí.',
    column: (name, n) => name || `Columna ${n}`,
    delimiter: 'Separadas por', delimiters: { ';': 'Punto y coma', ',': 'Coma', '\t': 'Tabulador', '|': 'Barra' },
    encoding: 'Caracteres', encodings: { 'utf-8': 'Moderno (UTF-8)', 'windows-1252': 'Más antiguo (Windows)' }, dateFormat: 'Formato de las fechas', headerRow: 'Los nombres de las columnas están en la línea',
    inverted: 'En este archivo las compras son positivas', use: 'Sí, está bien', useOpen: 'Seguir con estos movimientos', change: 'Revisar las columnas',
    missing: { date: 'Aún falta la fecha.', text: 'Aún falta el comercio o la persona.', amount: 'Aún falta el importe.' },
    good: (good, all) => (good === all ? `Los ${all} movimientos se pueden leer.` : `${good} de ${all} líneas son movimientos. Las demás se omiten, por ejemplo los totales.`), none: 'Todavía no se puede leer ningún movimiento. Revisa la fecha y el importe.',
  },

  review: {
    title: 'Ordenar', left: (n) => `quedan ${n}`, group: (n, total) => `${rows(n)}, ${chfExact(total)}`,
    question: '¿Qué era esto?', accept: (category) => `Aceptar ${category}`, pick: 'Elegir una categoría', otherLabel: 'Todas las categorías', more: 'Más exacto', parts: 'Más exacto, si quieres',
    always: (name) => `Recordar para ${name}`, alwaysHint: (past) => (past ? `También ${past === 1 ? 'cambia' : 'cambian'} ${count(past, 'movimiento anterior', 'movimientos anteriores')}.` : 'La próxima vez se clasifica solo.'),
    apartHint: '¿Alguno es otra cosa? Selecciónalo.', apart: (n) => `${rows(n)} con categoría propia.`, acceptApart: 'Aceptar', onlyRow: (date, amount) => `Solo para ${day(date)}, ${chfExact(amount)}`, withOthers: 'Como los demás',
    split: 'Dividir', privacy: 'Privacidad', transfer: 'Es un traspaso', undo: 'Deshacer', help: 'Teclas', skip: 'Más tarde', actions: 'Más para este grupo',
    progress: (done, total) => `${done} de ${total} movimientos hechos`,
    transferQuestion: '¿Cuál es la otra mitad?', transferLead: (amount) => `${chfExact(amount)} salieron de una cuenta y llegaron a otra. Encajan dos entradas.`, noneOfThese: 'Ninguna de estas',
    checking: 'Guardando, y un último vistazo.', endTitle: 'Todo clasificado.', endBody: (n, seconds) => `${rows(n)} en ${seconds < 90 ? count(Math.max(1, seconds), 'segundo', 'segundos') : count(Math.round(seconds / 60), 'minuto', 'minutos')}.`,
    endRules: (n) => (n ? `${count(n, 'comercio se clasificará solo', 'comercios se clasificarán solos')} a partir de ahora.` : ''), endMonth: (month) => `Ver ${monthName(month)}`,
    skippedTitle: (n) => `${rows(n)} para más tarde.`, again: 'Verlos ahora',
    empty: { title: 'Nada que ordenar.', body: 'Cada movimiento tiene su sitio. Los nuevos aparecen aquí después de una importación.', first: 'Importa tu primer archivo, y lo que la app no sepa clasificar aparece aquí.' },
    keysTitle: 'Teclas', keys: [['1 – 6', 'Elegir una categoría'], ['Enter', 'Aceptar'], ['C', 'Todas las categorías, con búsqueda'], ['↑ ↓', 'Pasar de una categoría a otra'], ['← →', 'Anterior o más tarde'], ['A', 'Recordar para este comercio, o no'], ['S', 'Dividir'], ['P', 'Privacidad'], ['T', 'Añadir una etiqueta'], ['U', 'Deshacer'], ['?', 'Esta lista']],
  },

  bills: {
    title: 'Facturas y contratos',
    reserve: 'Apartad',
    reserveBody: (start) => (start > 0 ? `al mes, y empezad con ${chf(start)} en la hucha.` : 'al mes.'),
    reserveWhy: 'Así, cada factura irregular de los próximos 12 meses está cubierta cuando llega.',
    noReserve: 'Ninguna factura irregular a la vista', noReserveBody: 'Cuando confirméis abajo las facturas anuales, semestrales o trimestrales, veréis aquí cuánto apartar.',
    timeline: 'Cuándo llegan las facturas irregulares', timelineText: (items) => items.map((i) => `${i.name}, ${chf(i.amount)}, ${dayYear(i.date)}`).join('. ') + '.',
    found: '¿Son facturas regulares?', foundLead: 'Lo parecen. Nada cuenta hasta que tú lo digas.', yes: 'Sí, lo es', no: 'No', confirmed: (n) => `${n} está en la lista.`, dismissed: (n) => `${n} no volverá a aparecer.`,
    subscriptions: 'Suscripciones', subscriptionsTotal: (yearly) => `${chf(yearly)} al año`, regular: 'Otras facturas regulares',
    aYear: 'al año', each: (amount, i) => `${chfExact(amount)} ${PER[i]}`, about: (amount, i) => `unos ${chf(amount)} ${PER[i]}`,
    increase: (from, to, date) => `Pasó de ${chfExact(from)} a ${chfExact(to)} en ${monthName(date)}`,
    ended: (date) => `Quizá terminada. Vista por última vez el ${day(date)}`, next: (date) => `Próxima:\u00a0${day(date)}`,
    worth: '¿Aún vale la pena?', answers: ['No', 'Regular', 'Sí'], worthMine: (a) => `Has dicho ${a.toLowerCase()}`, worthBoth: (a, partner, b) => (a === b ? `Los dos habéis dicho ${a.toLowerCase()}` : `Has dicho ${a.toLowerCase()}, ${partner} ha dicho ${b.toLowerCase()}`), changeAnswer: 'Cambiar',
    notABill: 'No es una factura', tidy: 'Algo de aquí no es una factura', tidyDone: 'Hecho',
    contracts: 'Contratos', addContract: 'Añadir un contrato', noContracts: 'Añade un contrato, y la app te recuerda su plazo 60, 30 y 7 días antes.',
    cancelBy: (by, end) => `Cancela antes del ${day(by)} para salir en ${monthName(end)}`, renews: 'Termina o se renueva el', daysLeft: (n) => (n === 0 ? 'Último día' : `${n === 1 ? 'Queda' : 'Quedan'} ${count(n, 'día', 'días')}`),
    tooLate: (end) => `El plazo ha pasado. Sigue después del ${dayYear(end)}`, waiting: (d) => (d ? `Cancelado. Se cierra cuando ya no se cobre nada hacia el ${day(d)}` : 'Cancelado. Vincúlalo a una factura para ver cuándo terminan los pagos'), charged: (d) => `Cancelado, pero cobrado otra vez el ${day(d)}`, over: 'Cancelado, y los pagos han terminado',
    letter: 'Escribir la carta',
    letterDialog: {
      title: (name) => `Cancelar ${name}`, lead: (by) => `Envíala certificada, como muy tarde el ${dayYear(by)}.`, language: 'Idioma', text: 'Carta', hint: 'Completa lo que está entre corchetes. Aquí no se guarda nada.',
      copy: 'Copiar', copied: 'Copiado.', copyFailed: 'El navegador no ha permitido copiar. Selecciona el texto y cópialo tú.', print: 'Imprimir', sent: 'La he enviado',
    },
    markCancelled: 'Lo he cancelado', unmark: 'Al final no está cancelado', edit: 'Editar', editTitle: 'Editar el contrato', name: '¿Qué es?', notice: 'Plazo de cancelación', noticeUnit: 'Días o meses', days: 'días', months: 'meses', linked: 'Se paga con', notLinked: 'Ninguna factura', delivery: 'Ya se incluyen siete días para la carta.', removed: 'Contrato quitado.', saved: 'Contrato guardado.', deadlinePreview: (by) => `Cancela antes del ${dayYear(by)}.`,
    empty: { title: 'Aún no hay facturas regulares', body: 'Después de tres meses de datos, las facturas que se repiten aparecen aquí solas. Entonces veis cuánto apartar para las grandes.' },
  },

  savings: {
    title: 'Ahorro', measured: 'Ahorro medido hasta ahora', nothing: 'Aún no se ha medido nada', nothingBody: 'Probad un cambio durante tres meses. Después veis aquí lo que de verdad ha quedado.', body: (n) => `gracias a ${count(n, 'prueba que funcionó', 'pruebas que funcionaron')}. Lo que costó más en otra parte ya está restado.`,
    running: (done) => (done === 0 ? 'Recién empezada' : `${count(done, 'mes', 'meses')} de 3`), since: (from) => `desde ${monthYear(from)}`, period: (from, to) => (from === to ? capital(monthYear(from)) : `De ${monthName(from)} a ${monthYear(to)}`),
    baseline: (amount) => `habitual ${bare(amount)}`, gross: (c) => `Menos gastado en ${c}`, moreSpent: (c) => `Más gastado en ${c}`, shifted: (c) => `Trasladado a ${c}`, net: 'Ahorrado de verdad', netSoFar: 'Ahorrado hasta ahora', netFailed: 'Lo que quedó al final',
    verdict: (outcome, gross, shifted, top, below) => {
      if (outcome === 'proven') return `Funcionó. ${below === 3 ? 'Los tres meses' : 'Dos de los tres meses'} quedaron por debajo de lo habitual.`
      if (outcome === 'not-proven') return shifted > 0 && top && shifted * 2 > gross ? `Esta no se mantuvo. ${top} absorbió ${shifted >= gross ? 'todo' : 'la mayor parte'}.` : 'Esta no se mantuvo. Bueno es saberlo.'
      return ''
    },
    watched: (names) => (names.length ? `La app también observa ${list(names)}, por si el dinero solo se va allí.` : 'No se observa ninguna otra categoría.'),
    chartText: (points, baseline) => `${baseline === null ? '' : `Habitual: ${chf(baseline)}. `}${points.map((p) => `${capital(monthYear(p.month))}: ${chf(p.actual)}`).join('. ')}.`,
    unusual: (month) => `${Month(month)} fue inusual, no contarlo`, stop: 'Parar', stopped: 'Parada antes de tiempo', tooEarly: 'No hay suficientes meses antes del inicio para comparar.', monthsMenu: 'No contar un mes',
    ideas: 'Ideas', noIdeas: 'Ahora mismo no hay ideas. Es buena señal.', ideasLater: 'Las ideas salen de vuestros propios movimientos, cuando haya tres meses completos.', tryIt: 'Probar', notForUs: 'No es para nosotros', declined: 'Fuera durante seis meses.', yearly: (amount) => `${chf(amount)} al año`,
    suggestion: (s: Suggestion) => {
      switch (s.type) {
        case 'unloved-subscription': return { title: `Dejar ${s.merchantName}`, reason: `Los dos habéis dicho que no vale ${chfExact(s.perPayment)} ${PER[s.interval]}.` }
        case 'price-increase': return { title: `Pensar si ${s.merchantName} aún vale la pena`, reason: `En ${monthName(s.date)} pasó de ${chfExact(s.from)} a ${chfExact(s.to)}.` }
        case 'category-up': return { title: `Devolver ${s.categoryName} a lo normal`, reason: `${chf(s.actual)} en ${monthName(s.month)}, normalmente ${chf(s.usual)}. Es la diferencia si cada mes fuera así.` }
        case 'small-purchases': return { title: `Prescindir más a menudo de ${s.merchantName}`, reason: `Unas ${s.perMonth} visitas al mes de ${chfExact(s.average)}, y a nadie le ha parecido que valiera la pena.` }
      }
    },
    startTitle: 'Probarlo durante tres meses', what: '¿Qué vais a hacer de otra manera?', where: '¿Qué categoría debe bajar?', watch: '¿Adónde podría ir el dinero en su lugar?', watchHint: 'Si estas suben, se resta del ahorro.', start: (month) => `Empezar en ${monthName(month)}`, started: 'En marcha. Veréis el primer resultado después de un mes completo.', own: 'Probar algo vuestro',
    past: 'Lo que habéis probado', measureNote: 'Comparado con vuestro mes habitual: el valor central de los seis meses anteriores.', goals: '¿Ahorráis para algo? Objetivos de ahorro', watchMore: 'Añadir otra',
  },

  checkIn: {
    title: (month) => `Balance de ${monthName(month)}`, leave: 'Guardar y salir', steps: { import: 'Importar', review: 'Ordenar', rate: 'Valorar', results: 'Notas', goal: 'Objetivo', done: 'Hecho' }, stepOf: (n, name) => `Paso ${n} de 5: ${name}`,
    importTitle: (month) => `¿Está todo ${monthName(month)}?`, through: (d) => (d ? `hasta el ${day(d)}` : 'aún nada'), complete: 'Completo', incomplete: 'Faltan algunos días', addFiles: 'Añadir archivos', importDone: 'Está todo', importAnyway: 'Seguir sin ellos',
    reviewTitle: (n) => (n ? `${rows(n)} ${n === 1 ? 'necesita' : 'necesitan'} un vistazo` : 'Todo está clasificado'), reviewStart: 'Clasificarlos ahora', reviewWhy: 'Así las cifras del mes son correctas.', reviewNothing: 'Aquí no hay nada que hacer.', reviewLater: 'Más tarde', next: 'Siguiente',
    rateTitle: '¿Valió la pena?', rateOf: (n, total) => `${n} de ${total}`, answers: [['Sí', 'Lo volvería a comprar'], ['Regular', 'Estuvo bien'], ['No', 'Podría haber pasado sin ello']], rateSecret: (partner) => `${partner} solo ve tus respuestas después de valorar las mismas compras.`, rateFinish: 'Terminar de valorar', rateFinishBody: 'Aún puedes volver atrás y cambiar una respuesta. Después son definitivas.', rateDone: 'Esa era la última.', rateNone: 'Este mes no hay nada que valorar.',
    waitingTitle: (partner) => `Ahora le toca a ${partner}.`, waitingBody: (partner, started) => (started ? `${partner} ha empezado. En cuanto termine, el resultado se abre aquí.` : `En cuanto ${partner} también haya valorado, el resultado se abre aquí. Hasta entonces, tus respuestas se quedan contigo.`), waitingAction: 'Volver a tu mes', waitingCheck: 'Mirar otra vez', resultsKept: (kept, month) => (kept >= 0 ? `En ${monthName(month)} os quedaron ${chf(kept)}.` : `En ${monthName(month)} os faltaron ${abs(kept)}.`),
    agreeYes: 'Valió la pena para ambas personas', agreeNo: 'No valió la pena para nadie', agreeMeh: 'Bien para ambas personas', differ: (names) => `Veis de otra manera ${list(names)}.`, talk: 'Para hablarlo', answer: ['No', 'Regular', 'Sí'], you: 'Tú', agreement: (same, all) => `Estáis de acuerdo en ${same} de ${all}.`,
    verdict: { cut: 'A nadie le importa mucho. Un buen sitio para recortar.', keep: 'Os encanta. No lo toquéis.', talk: 'Lo veis de otra manera.' }, verdictsTitle: 'En todos vuestros balances',
    toGoal: 'Elegir un objetivo', seeResults: 'Ver otra vez el resultado', goalTitle: 'Una cosa para el mes que viene', goalLead: 'Elegid una. Más de una rara vez funciona.', goalOwn: 'Algo vuestro', goalAgain: 'Mantener el del mes pasado', goalOwnHint: 'Por ejemplo: cocinar los domingos', goalSave: 'Este es nuestro objetivo', goalSaved: (partner, mine) => (mine ? 'Tu objetivo' : `${partner} ha elegido este objetivo`), goalKeep: 'Bien, hagamos eso', goalChange: 'Elegir otro', goalNone: 'Terminar sin objetivo',
    doneTitle: (month) => `${Month(month)} está hecho.`, doneBody: (goal) => (goal ? `Vuestro objetivo: ${goal}.` : 'Hasta el mes que viene.'), doneAction: 'Volver a tu mes',
  },

  ahead: {
    tab: 'Previsión', title: 'Los próximos 12 meses', lead: 'Lo que entra, lo que sale y lo que crece, si todo sigue así.', form: 'Lo que sabéis', result: 'Qué esperar', details: 'En detalle',
    salary: (name) => `Sueldo neto, ${name}`, payments: (name) => `Pagas al año, ${name}`, use: (amount, from) => `Usar ${chf(amount)} de ${from}`,
    other: 'Otros ingresos al mes', otherHint: 'Ayuda por hijos, alquileres, un trabajo extra.', spending: 'Un mes normal cuesta',
    spendingUsual: (amount, months) => `Vacío cuenta como siempre: ${chf(amount)}, ${months === 1 ? 'como vuestro último mes' : `el valor mediano de vuestros últimos ${months} meses`}, sin facturas anuales.`,
    spendingNeeded: 'Basta una cifra aproximada. Después de la primera importación la app la conoce.',
    balance: 'Hoy en vuestras cuentas', balanceHint: 'Todas las cuentas juntas, con inversiones si queréis.', balanceDate: (d) => `A fecha del ${dayYear(d)}. Actualizadlo de vez en cuando.`,
    shared: 'Estas cifras las veis y las cambiáis en común.', saved: 'Guardado para ambas personas.', unreadable: 'Escribe un importe como 5400.',
    keep: 'En un año os quedan', lose: 'En un año os faltan', have: 'Dentro de un año tenéis',
    more: (kept) => (kept === 0 ? 'lo mismo que hoy.' : `${abs(kept)} ${kept > 0 ? 'más' : 'menos'} que hoy.`),
    fromImports: 'Con los ingresos habituales de vuestras importaciones. Escribid vuestros sueldos para ser exactos, también con 13 pagas.', missing: (name) => `No hay nada escrito para ${name}, así que no cuenta ningún ingreso.`,
    chart: 'En vuestras cuentas al final de cada mes', chartKept: 'Lo que os ha quedado al final de cada mes',
    chartText: (months) => `${months.map((m) => `${capital(monthYear(m.month))}: ${chf(m.balance)}`).join('. ')}.`,
    year: 'Todo el año', comesIn: 'Entra', goesOut: 'Sale', leftOver: 'Queda', goesOn: 'Si todo sigue así', inYears: (n) => (n === 1 ? 'En 1 año' : `En ${n} años`),
    noGuess: 'Sin intereses, sin ganancias de inversiones y sin subidas de precios. Eso sería adivinar.',
    months: 'Mes a mes', month: 'Mes', in: 'Entra', out: 'Sale', left: 'Queda', bare,
    billsNote: 'Las facturas anuales están en su mes en cuanto las confirméis.', billsLink: 'Ir a las facturas',
    empty: 'Escribid un sueldo y lo que cuesta un mes normal.', emptySalary: 'Escribid un sueldo.', emptyBody: 'Entonces veis aquí lo que traen los próximos 12 meses. Después de vuestra primera importación, la app completa lo habitual.',
  },

  goals: {
    tab: 'Objetivos', title: 'Objetivos de ahorro', lead: 'Para qué queréis apartar dinero, y si os llega.',
    add: 'Añadir un objetivo de ahorro', change: 'Cambiar el objetivo de ahorro', both: 'Lo podéis ver y cambiar en común.',
    name: '¿Para qué es?', amount: 'Cuánto cuesta', putAside: 'Ya apartado', putAsideHint: 'Vacío cuenta como nada.', unreadable: 'Escribe un importe, por ejemplo 3000.', tooSmall: 'Escribe más de 0.', negative: 'Escribe 0 o más.', tooLarge: (most) => `Escribe como máximo ${chf(most)}.`,
    by: 'Para finales de', month: 'Mes', year: 'Año',
    of: (putAside, amount) => `${chf(putAside)} de ${chf(amount)}`, until: (month) => `para finales de ${monthYear(month)}`,
    reached: 'Ya está todo apartado.', past: (missing) => `Todavía faltan ${chf(missing)}, y no queda ningún mes entero.`,
    perMonth: (amount) => `Apartad ${chf(amount)} al mes.`, enough: (amount) => `Os llega: apartad ${chf(amount)} al mes.`,
    later: (amount, month) => `No a tiempo: hacen falta ${chf(amount)} al mes, y con lo que sobra solo llegáis a finales de ${monthYear(month)}.`,
    never: (amount) => `No a la vista: hacen falta ${chf(amount)} al mes, y lo que sobra no alcanza ni en diez años.`,
    measured: (from) => `Cuenta lo que sobra según la previsión, a partir de ${monthYear(from)}. Lo que hay hoy en vuestras cuentas no cuenta.`,
    order: 'Primero van los objetivos con el mes más cercano.', noForecast: 'Para ver si os llega, decid cuánto ganáis y gastáis.', toForecast: 'Ir a la previsión',
    empty: 'Todavía no hay nada para lo que ahorrar.', emptyBody: 'Añadid un objetivo de ahorro y veréis cuánto apartar cada mes.',
    added: 'Objetivo de ahorro añadido.', saved: 'Objetivo de ahorro guardado.', deleted: 'Objetivo de ahorro borrado.', inMonth: (name) => `Objetivo de ahorro: ${name}`,
  },

  whatIf: {
    title: 'Y si', lead: 'Según vuestros últimos 12 meses. Nada de esto cambia vuestros datos.', changes: '¿Qué cambiaría?', result: 'Lo que supondría',
    salary: 'Otro sueldo', salaryNote: 'Escribe el nuevo importe neto. Trabajar al 80\u00a0% no significa el 80\u00a0% del neto: las deducciones y los impuestos cambian por tramos. Pregunta en recursos humanos o usa una calculadora de sueldo neto.', now: (amount) => `ahora ${chf(amount)}`, asToday: (amount) => `Vacío cuenta como hoy: ${chf(amount)}`, unreadable: 'Escribe un importe como 1250.50. Hasta entonces cuenta como hoy.', newNet: 'Nuevo neto al mes', whichSalary: '¿Qué sueldo?', whichBill: '¿Qué factura?', slider: (c) => `Cuánto en ${c}`,
    bill: 'Otra factura', billPer: (i) => `Nuevo importe ${PER[i]}`, category: 'Más o menos de algo', percent: (n) => (n === 0 ? 'como hoy' : `${Math.abs(n)} % ${n < 0 ? 'menos' : 'más'}`), about: (amount) => `unos ${chf(amount)} al mes`,
    monthly: 'Algo cada mes', once: 'Algo una vez', label: '¿Qué es?', cost: 'Cuesta', income: 'Aporta', direction: 'Dirección', amount: 'Importe', sofar: 'Un mes típico', inMonth: '¿En qué mes?', add: 'Añadir un cambio', addWhat: '¿Qué tipo de cambio?', remove: (n) => `Quitar ${n}`, balance: 'Hoy en vuestras cuentas', balanceHint: 'Solo hace falta para el saldo más bajo.',
    typical: 'Un mes típico', worst: 'El mes más justo', yearly: 'Todo el año', lowest: 'Saldo más bajo', today: 'Hoy', scenario: 'Y si',
    sentence: (before, after) => (before === after ? 'Añade un cambio para ver qué hace con un mes típico.' : `Un mes típico os dejaría ${chf(after)} en vez de ${chf(before)}.`),
    sentenceHead: 'Un mes típico os deja', diff: (d) => (d === 0 ? 'lo mismo que hoy' : `${abs(d)} ${d > 0 ? 'más' : 'menos'} que hoy`), chartText: (months) => months.map((m) => `${capital(monthYear(m.month))}: hoy ${chf(m.before)}, y si ${chf(m.after)}`).join('. ') + '.',
    save: 'Guardar este escenario', saveAs: 'Nombre', saved: 'Escenario guardado.', open: 'Escenarios guardados', deleted: 'Escenario eliminado.', untitled: 'Nuevo escenario', update: 'Guardar los cambios',
    empty: { title: 'Demasiado pronto para simular', body: 'Importa al menos tres meses completos. Después podréis probar con ellos aquí.' },
  },

  picker: {
    title: 'Elegir una categoría', search: 'Buscar una categoría', hint: 'Buscar, por ejemplo gasolina', results: 'Categorías que encajan', found: (n) => `${n} encontradas`,
    noSpending: 'No es un gasto', nothing: (typed) => `No hay ninguna categoría para «${typed}».`,
    addLead: '¿Crearla ahora? Puedes cambiarla después en Hogar.', addAlso: (typed) => `¿Ninguna encaja? Crea «${typed}» como categoría propia.`,
    addFlexible: 'Crear como flexible', addFixed: 'Crear como fija',
    hidden: (name) => `${name}: categoría oculta.`, showAgain: 'Mostrarla de nuevo y usarla',
    back: 'Volver a todas las categorías', inGeneral: (name) => `${name}, en general`, everythingIn: (name) => `Todo en ${name}`,
    addTo: (name) => `Añadir a ${name}`, addAlsoTo: (typed, name) => `¿Ninguna encaja? Añade «${typed}» a ${name}.`,
  },

  categories: {
    title: 'Categorías', lead: (partner) => `${partner} y tú usáis las mismas, y veis los mismos nombres. Abre una para cambiarle el nombre, ocultarla o añadir subcategorías.`,
    invested: 'Inversiones', income: 'Ingresos', add: 'Añadir una categoría', addIt: 'Añadir', addPart: 'Añadir una subcategoría', newIn: (name) => `Nueva en ${name}`,
    about: {
      FLEXIBLE: 'Distintos cada mes, y decidís vosotros.', FIXED: 'Vuelven solos, como el alquiler o el seguro.',
      INVESTED: 'Sigue siendo vuestro, solo que en otra forma: ETF, acciones, pilar 3a. No es un gasto.', INCOME: 'Dinero que entra.',
    },
    name: 'Nombre', kind: '¿Qué tipo de gasto es?', save: 'Guardar', saved: 'Guardado.', added: (name) => `${name}: categoría añadida.`,
    partHint: (name) => `Cuenta en ${name}. La ves cuando abres ${name}.`,
    hide: 'Ocultar', show: 'Mostrar de nuevo', hidden: 'Oculta', wasHidden: (name) => `${name}: categoría oculta.`, shown: (name) => `${name} ha vuelto.`,
    hideHint: 'Ya no se ofrece, y los movimientos nuevos no van a ella. Los que contiene se quedan y siguen contando.',
    partCount: (n) => count(n, 'subcategoría', 'subcategorías'), someOf: (n, all) => `${n} de ${all}`, edit: 'Cambiar nombre u ocultar', rename: 'Cambiar nombre',
    parts: 'Subcategorías', rest: 'Sin subcategoría', count: (n) => `${n} categorías, las mismas para ambas personas.`,
  },

  sortAgain: {
    line: (n) => `Ahora la app conoce más comercios. ${rows(n)} ${n === 1 ? 'puede' : 'pueden'} ir a un sitio mejor.`,
    look: 'Ver adónde', title: 'Adónde irían',
    lead: (n, open) => `${open === 0 ? 'Fue la app la que los puso donde están ahora.' : open === n ? `Aún no ${n === 1 ? 'tiene' : 'tienen'} categoría.` : `${open} de ellos aún no ${open === 1 ? 'tiene' : 'tienen'} categoría. Los demás los clasificó la app.`} Lo que elegisteis vosotros se queda.`,
    rows, more: (n) => `${n} categorías más`,
    between: 'También cambia lo que se cuenta entre vosotros.',
    leaves: (names) => `Hay movimientos que salen de ${list(names)}, donde tenéis un límite o un experimento en marcha.`,
    first: 'Hay movimientos que pueden ir a una categoría mejor. Clasificadlos primero y después se podrá medir.', toReview: 'Ir a Ordenar',
    sort: 'Clasificarlos', later: 'Ahora no', done: 'Los movimientos están clasificados.',
  },

  learned: {
    count: (n) => (n === 1 ? '1 comercio se clasifica solo.' : `${n} comercios se clasifican solos.`),
    lead: 'Los movimientos nuevos de estos comercios se clasifican solos. Toca uno para cambiar adónde va.',
    search: 'Buscar un comercio o una categoría',
    none: (typed) => `Aquí no hay nada para «${typed}».`,
    rows: (n) => (n === 0 ? 'Aún no ha clasificado nada solo.' : `Ha clasificado solo ${count(n, 'movimiento', 'movimientos')}.`),
    see: 'Ver sus movimientos',
    goes: 'Va a',
    only: (range) => `Solo para importes: ${range}.`,
    moves: (n) => (n === 0 ? 'A partir de ahora, los movimientos nuevos van allí.' : `${n === 1 ? 'También cambia el movimiento que ha clasificado' : `También cambian los ${n} movimientos que ha clasificado`}. Lo que elegiste a mano se queda.`),
    save: 'Guardar',
    saved: (shop, category) => `${shop} ahora va a ${category}.`,
    theirs: (partner) => `Lo decidió ${partner}, así que solo ${partner} puede cambiarlo.`,
  },

  household: {
    title: 'Hogar', titleFor: (a, b) => list([a, b]), accounts: 'Cuentas', yours: 'tuya', ours: 'en común', through: (d) => (d ? `hasta el ${dayYear(d)}` : 'aún sin importar'), partnerNote: (partner) => `Las cuentas propias de ${partner} no aparecen aquí. Solo ves los movimientos que ${partner} comparte.`,
    rules: 'Lo que la app ha aprendido', noAccounts: 'Aún no hay ninguna cuenta. El primer archivo que importes abre una.', noRules: 'Aún nada. Elige «Siempre» cuando clasifiques un movimiento.', ruleRange: (min, max) => (min !== null && max !== null ? `de ${chf(min)} a ${chf(max)}` : max !== null ? `hasta ${chf(max)}` : `desde ${chf(min ?? 0)}`), forget: 'Olvidar', ruleBy: (partner) => `de ${partner}`, forgotten: 'Olvidada. Los movimientos ya clasificados se quedan como están.',
    look: 'Aspecto', themes: { system: 'Como el dispositivo', light: 'Claro', dark: 'Oscuro' }, privacy: 'Quién ve qué',
    changePassword: 'Cambiar la contraseña', changePasswordBody: 'En todos los demás sitios se cerrará tu sesión.', currentPassword: 'Contraseña actual', newPassword: 'Contraseña nueva', savePassword: 'Guardar la contraseña nueva', passwordChanged: 'Tu contraseña ha cambiado. En todos los demás sitios se ha cerrado tu sesión.',
    money: 'Vuestro dinero', onlyYou: 'Solo para ti',
    signedInAs: (name) => `Sesión de ${name}`,
  },
}
