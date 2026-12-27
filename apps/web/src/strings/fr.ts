import type { ChangeReason, Interval, NextAction, Suggestion, Visibility } from '@rappen/core'
import type { Words } from './en.ts'
import { abs, bare, capital, chf, chfExact, count, dates, firstOf, listWith } from './format.ts'

/** French puts a space before : ; ? ! and inside « », and a line must never end there. */
function spaced<T>(words: T): T {
  if (typeof words === 'string') return words.replace(/ (?=[:;?!»])|(?<=«) /g, '\u00a0') as T
  if (typeof words === 'function') return ((...values: unknown[]) => spaced((words as unknown as (...all: unknown[]) => unknown)(...values))) as T
  if (Array.isArray(words)) return words.map(spaced) as T
  if (words && typeof words === 'object') return Object.fromEntries(Object.entries(words).map(([key, inner]) => [key, spaced(inner)])) as T
  return words
}

/** One person is "tu", both together are "vous". */
export const calendar = dates({
  months: ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'],
  short: ['janv', 'févr', 'mars', 'avr', 'mai', 'juin', 'juil', 'août', 'sept', 'oct', 'nov', 'déc'],
  day: (n, month) => `${n === 1 ? '1er' : n} ${month}`,
})
const { monthName, monthYear, periodName, day, dayYear } = calendar
const list = listWith('et')
const rows = (n: number) => count(n, 'écriture', 'écritures')
/** "de Marco", but "d’Anna" and "d’avril". */
const de = (name: string) => (/^[aeiouyàâäéèêëîïôöûü]/i.test(name) ? `d’${name}` : `de ${name}`)
const Month = (month: string) => capital(monthName(month))

const PER: Record<Interval, string> = { monthly: 'par mois', quarterly: 'par trimestre', 'half-yearly': 'par semestre', yearly: 'par an' }
const BILL: Record<Interval, string> = { monthly: 'mensuelle', quarterly: 'trimestrielle', 'half-yearly': 'semestrielle', yearly: 'annuelle' }

/** As they are written below. The app takes `t`. */
export const written: Words = {
  app: 'Rappenspalter',
  promise: 'Dix minutes par mois, et vous savez quoi changer.',
  language: { title: 'Langue', note: (partner) => `Seulement pour toi. ${partner} a la sienne.` },
  nav: { month: 'Mois', review: 'Trier', savings: 'Épargne', bills: 'Factures', spending: 'Dépenses', ahead: 'Prévoir', import: 'Importer', safety: 'Sécurité', household: 'Ménage', logout: 'Quitter', main: 'Menu principal', skip: 'Aller au contenu' },
  common: {
    importFile: 'Importer un fichier',
    cancel: 'Annuler', close: 'Fermer', save: 'Enregistrer', undo: 'Annuler', retry: 'Réessayer', back: 'Retour', remove: 'Retirer', delete: 'Supprimer', loading: 'Un instant',
    around: (date) => `vers le ${date}`,
  },

  errors: {
    'login-failed': 'Cet e-mail et ce mot de passe ne vont pas ensemble. Vérifie les deux et réessaie.',
    'too-many-attempts': 'Trop d’essais. Attends une minute, puis réessaie.',
    'signed-out': 'Ta session est terminée. Connecte-toi pour continuer.',
    'not-found': 'Ceci n’existe plus. Reviens en arrière et choisis autre chose.',
    invalid: 'Cela ne convient pas. Vérifie ta saisie et réessaie.',
    'file-too-large': 'C’est trop à la fois : 10 Mo par fichier, 40 Mo au total. Prends moins de fichiers ou une période plus courte.',
    'splits-do-not-balance': 'Les parties ne donnent pas le montant total.',
    'transfer-is-shared': 'Les transferts ne comptent dans aucun total, il n’y a donc rien à cacher.',
    'import-not-ready': 'Il manque encore une réponse pour un fichier. Rien n’a été importé.',
    'already-running': 'Vous essayez déjà quelque chose dans cette catégorie. Terminez d’abord cet essai.',
    'baseline-too-short': 'Il n’y a pas encore de point de comparaison. Importe d’abord au moins trois mois complets.',
    'not-ready': 'Cette étape n’est pas encore ouverte. Recharge la page pour voir où vous en êtes.',
    'setup-code-wrong': 'Ce n’est pas le code d’installation. Il se trouve dans les réglages du serveur, sous SETUP_CODE.',
    'phone-code-wrong': 'Ce code ne correspond pas. L’application en montre un nouveau toutes les trente secondes, et un code de secours ne sert qu’une fois.',
    'code-wrong': 'Ce code n’est plus valable ou contient une faute de frappe. Vérifie-le ou demandes-en un nouveau.',
    'proof-needed': 'Confirme d’abord que c’est bien toi.',
    'password-wrong': 'Ce n’est pas ton mot de passe actuel.',
    'password-weak': 'Ce mot de passe est trop facile à deviner. Prends plusieurs mots sans rapport entre eux.',
    'password-outdated': 'Pour internet, ce mot de passe est trop facile à deviner. Choisis-en un nouveau avec « Mot de passe oublié ? ».',
    'link-wrong': 'Ce lien n’est plus valable. Il fonctionne une fois, pendant 30 minutes. Demandes-en un nouveau.',
    'name-taken': 'Il y a déjà une catégorie de ce nom ici.',
    'email-taken': 'Cet e-mail est déjà utilisé ici. Prends-en un autre.',
    'balance-changed': 'Ce qu’il y a entre vous a changé. Rien n’a été noté. Vérifie le nouveau montant.',
    'too-late-to-undo': 'Il est trop tard pour annuler : autre chose a été saisi depuis.',
    unexpected: 'Une erreur s’est produite de notre côté. Rien n’a été modifié. Réessaie.',
    offline: 'L’app n’arrive pas à joindre son serveur. Vérifie qu’il fonctionne, puis réessaie.',
  },
  errorTitle: 'Le chargement a échoué',
  crashed: { title: 'Cette page a trébuché', body: 'Tes données vont bien. Recharge la page pour continuer.', action: 'Recharger' },
  notFound: { title: 'Rien ici', body: 'Cette adresse ne mène nulle part.', action: 'Aller à ton mois' },

  login: {
    title: 'C’est bon de te revoir.',
    email: 'E-mail', password: 'Mot de passe', submit: 'Se connecter',
    demo: 'Fais un tour', demoBody: 'Lea et Marco sont inventés, et leur argent aussi.',
    openDemo: 'Cette copie n’est qu’à toi, et elle est supprimée après un jour. N’importe pas tes propres fichiers, s’il te plaît.',
    as: (name) => `Continuer comme ${name}`, or: 'Ou avec ton mot de passe',
    forgot: 'Mot de passe oublié ?',
    stay: 'Garder la session ouverte 14 jours', stayHint: 'Seulement si personne d’autre n’utilise cet ordinateur.',
    ended: 'Ta session a été fermée après 15 minutes sans activité.',
    stillThere: 'Tu es toujours là ?', stillThereBody: 'Dans moins d’une minute, ta session se fermera pour que personne d’autre ne voie votre argent.', here: 'Je suis là',
  },
  secondStep: {
    title: 'Ton téléphone comme deuxième clé', why: 'Cette app est sur internet. En plus du mot de passe, elle demande donc un code que seul ton téléphone connaît.',
    needsApp: 'Il te faut une app d’authentification sur ton téléphone, par exemple Google Authenticator, 2FAS ou « Mots de passe » sur un iPhone.', haveApp: 'J’en ai une',
    scan: 'Scanne ceci avec l’app :', picture: 'Image pour l’app d’authentification', openHere: 'Ouvrir sur ce téléphone', orType: 'Ou saisis cette clé dans l’app :',
    code: 'Code de l’app', codeHint: 'Six chiffres. L’app en montre de nouveaux toutes les 30 secondes.', confirm: 'Vérifier le code',
    enterTitle: 'Et maintenant le code', enterBody: 'Ouvre l’app d’authentification sur ton téléphone. Elle montre six chiffres pour Rappenspalter.',
    useRecovery: 'Je n’ai pas mon téléphone', useApp: 'Utiliser l’app quand même', recoveryCode: 'Code de secours', recoveryBody: 'Prends un des codes de secours que tu as gardés. Chacun sert une fois.',
    codesTitle: 'Pour le jour où ton téléphone n’est plus là', codesBody: 'Avec un de ces codes, tu entres quand même. Chacun sert une fois. Ils ne sont montrés que maintenant : garde-les avec tes papiers importants, pas sur ton téléphone.',
    copy: 'Copier', copied: 'Copié', save: 'Enregistrer dans un fichier', kept: 'Je les ai mis en lieu sûr', done: 'Terminé',
  },

  reset: {
    forgotTitle: 'Mot de passe oublié ?', forgotBody: 'Nous t’envoyons un lien pour en choisir un nouveau.', send: 'Envoyer le lien',
    sentTitle: 'Regarde dans ta boîte', sentBody: 'Si cet e-mail a un accès ici, un lien est en route. Il fonctionne pendant 30 minutes. Rien ? Regarde dans le dossier spam.',
    tooMany: 'Trop de demandes pour l’instant. Regarde dans ta boîte, aussi dans le spam : un lien y est peut-être déjà. Sinon, réessaie dans une heure.',
    noMail: 'Cette app ne peut pas envoyer d’e-mails. La personne qui la gère peut créer un lien pour un nouveau mot de passe. Le README explique comment.',
    title: 'Choisis un nouveau mot de passe', body: 'Ensuite, toutes tes sessions seront fermées.', another: 'Envoie-moi un nouveau lien',
    doneTitle: 'Ton nouveau mot de passe est actif', doneBody: 'Connecte-toi maintenant avec lui.',
  },

  safety: {
    title: 'Connexion et sécurité', lead: 'Ton mot de passe, ton téléphone comme deuxième clé, et où ta session est ouverte.',
    login: 'Comment tu te connectes', codes: 'Codes de secours',
    secondStep: 'Ton téléphone comme deuxième clé', on: 'C’est activé : pour entrer, il faut ton mot de passe et un code du téléphone.',
    offer: 'Veux-tu ton téléphone comme deuxième clé ? Personne n’entrera plus avec ton seul mot de passe, et il suffit d’une minute.',
    codesLeft: (n) => (n === 1 ? 'Il reste un code de secours.' : `Il reste ${n} codes de secours.`),
    setUp: 'Configurer', newPhone: 'Utiliser un autre téléphone', newCodes: 'Créer de nouveaux codes de secours', turnOff: 'Désactiver', offBody: 'Ensuite, ton mot de passe suffira pour entrer.',
    prove: 'Montre d’abord que c’est bien toi.', oldCodes: 'Le serveur a un nouveau secret. Crée de nouveaux codes de secours : les anciens ne marcheront bientôt plus.', codeOrRecovery: 'Code de l’app ou code de secours',
    devices: 'Où ta session est ouverte', here: 'ici', since: (at, address) => `depuis le ${at}, adresse ${address}`,
    lastUsed: (at, from) => `dernière utilisation ${at}, depuis ${from}`, end: 'Fermer', endOne: (device) => `Fermer la session sur ${device}`, ended: 'Cette session est fermée.', devicesNote: '« Se déconnecter » dans le menu les ferme toutes à la fois.',
    backups: 'Sauvegardes', lastBackup: (at) => `La dernière réussie date du ${at}. Une nouvelle est faite chaque jour.`, noBackup: 'Il n’y en a pas encore. La première est faite juste après le démarrage.', backupLate: 'Il n’y a pas de sauvegarde réussie depuis plus d’un jour. La personne qui gère le serveur devrait regarder.',
    events: 'Ce qui s’est passé', noEvents: 'Encore rien.', more: (n) => `En montrer ${n} de plus`, eventsNote: 'Personne d’autre ne le voit. C’est effacé après 90 jours au plus tard. Quelque chose ne vient pas de toi ? Change ton mot de passe.',
    kinds: { login: 'Connexion', 'wrong-password': 'Mauvais mot de passe', 'wrong-code': 'Mauvais code', 'password-only': 'Bon mot de passe, mais le code manquait', 'password-outdated': 'Bon mot de passe, mais trop simple pour un serveur', 'recovery-code': 'Code de secours utilisé', 'password-changed': 'Mot de passe changé', 'reset-asked': 'Lien pour un nouveau mot de passe envoyé', 'password-reset': 'Nouveau mot de passe choisi par lien', 'second-step-on': 'Téléphone configuré comme deuxième clé', 'second-step-off': 'Deuxième clé désactivée', 'new-codes': 'Nouveaux codes de secours', invited: 'Code créé pour l’autre personne', 'invite-withdrawn': 'Code retiré', 'partner-joined': 'L’autre personne a rejoint', 'session-moved': 'Une connexion est venue d’un autre navigateur', 'session-ended': 'Autre connexion terminée', 'logged-out': 'Toutes les sessions fermées' },
  },

  setup: {
    title: 'Installation', leave: 'Finir plus tard', next: 'Suivant', later: 'Je le ferai plus tard', goOn: 'Continuer sans autre fichier', again: 'Refaire l’installation',
    steps: { you: 'Toi', partner: 'À deux', accounts: 'Comptes', settings: 'Réglages', import: 'Premier fichier', salary: 'Salaire', ready: 'Prêt' },
    stepOf: (n, all, name) => `Étape ${n} sur ${all} : ${name}`,
    youTitle: 'Bienvenue. Qui es-tu ?', youBody: 'Cela prend environ cinq minutes. Tout reste sur cet ordinateur.', youBodyServer: 'Cela prend environ cinq minutes. Tout reste sur ce serveur.', setupCode: 'Code de configuration', setupCodeHint: 'Il se trouve dans les réglages de ce serveur, sous SETUP_CODE.',
    yourName: 'Ton prénom', emailHint: 'Seulement pour se connecter. Rien n’y est jamais envoyé.', emailHintMail: 'Pour se connecter, et pour les e-mails sur ta connexion. Jamais rien sur l’argent.',
    passwordHint: (n) => `Au moins ${n} caractères.`, showPassword: 'Afficher le mot de passe',
    noReset: 'Garde-le en lieu sûr. Si tu l’oublies, seule la personne qui gère cette app peut t’aider.', passwordIdea: 'Le mieux : plusieurs mots sans rapport entre eux.',
    partnerTitle: 'Avec qui partages-tu ton argent ?', partnerBody: 'Un prénom suffit pour l’instant. Cette personne choisira elle-même son mot de passe plus tard, et tu ne le verras jamais.', partnerName: 'Son prénom',
    accountsTitle: 'Quels comptes utilisez-vous ?', accountsBody: (partner) => `Ajoute ceux que tu veux importer : votre compte commun, le tien, ta carte de crédit. ${partner} ajoutera ses propres comptes.`,
    iban: 'IBAN (facultatif)', ibanHint: 'Avec lui, l’app reconnaît toute seule les fichiers de ce compte.', ibanWrong: 'Cet IBAN est incomplet ou contient une faute de frappe.',
    another: 'Ajouter un autre compte', removeOne: (name) => `Retirer ${name}`, removed: (name) => `${name} : compte retiré.`,
    settingsTitle: (partner) => `Ce que voit ${partner}`, settingsBody: (partner) => `Vous voyez toujours tous les deux les comptes communs. Les écritures de tes propres comptes sont d’abord partagées aussi, et tu décides pour chacune ce que voit ${partner}.`,
    settingsHow: 'Pour changer cela, ouvre une écriture et choisis un niveau. C’est possible à tout moment.',
    importTitle: 'Ton premier fichier bancaire',
    importHow: ['Connecte-toi à ton e-banking et cherche « Exporter » ou « Télécharger » près de tes écritures.', 'Choisis camt.053 si ta banque le propose, sinon CSV.', 'Prends si possible les douze derniers mois. Trois suffisent pour commencer, et avec plus l’app trouve aussi les factures annuelles.'],
    salaryTitle: 'Combien gagnes-tu ?', salaryBody: (partner) => `L’app peut ainsi prévoir vos 12 prochains mois. Tu les trouves sous Prévoir et tu peux tout y changer à tout moment. ${partner} voit aussi ces chiffres et peut ajouter son propre salaire.`,
    readyTitle: (name) => `Tout est prêt, ${name}.`, readyBody: 'Dès maintenant, cela prend dix minutes, une fois par mois.', finish: 'Aller à ton mois',
    routine: [['Importer', 'Chacun charge les derniers fichiers de la banque. Ce qui est déjà là n’est jamais ajouté deux fois.'], ['Trier', 'Classez les quelques commerces que l’app ne connaît pas encore. Elle s’en souvient.'], ['Bilan', 'Dites ce qui valait la peine, regardez les réponses ensemble et choisissez un objectif.']],
    inviteTitle: (partner) => `Faire entrer ${partner}`, inviteBody: (partner) => `${partner} a besoin d’un code une seule fois, pour choisir son propre mot de passe.`,
    openCode: (partner, until) => `Un code pour ${partner} attend encore, jusqu’au ${until}. Par sécurité, il n’est affiché qu’une fois.`, withdraw: 'Le retirer', withdrawn: 'Le code ne marche plus.', newCode: 'Créer un nouveau code',
    makeCode: (partner) => `Créer un code pour ${partner}`, codeHowServer: (partner, days) => `Donne-le à ${partner} en personne ou par téléphone. Sur la page de connexion, « J’ai un code » permet d’entrer. Il sert une fois et reste valable ${days} jours. Un nouveau code le remplace.`,
    codeHow: (partner, days) => `Note-le pour ${partner}. Sur la page de connexion de cet ordinateur, « J’ai un code » permet d’entrer. Il sert une fois et reste valable ${days} jours. Un nouveau code le remplace.`,
    handOver: (partner) => `${partner} est là maintenant`,
    haveCode: 'J’ai un code', joinTitle: 'C’est bien que tu sois là.', joinBody: 'Choisis ton propre mot de passe. Personne d’autre ne le saura.', code: 'Code', join: 'Rejoindre', toLogin: 'Aller à la connexion',
  },

  year: {
    title: 'Bilan de l’année', link: (year) => `Toute l’année ${year}`, go: (year) => `Aller à ${year}`, keys: 'Les flèches gauche et droite changent d’année.',
    kept: 'Il vous est resté', keptTail: (year, soFar) => `en ${year}${soFar ? ' jusqu’ici' : ''}.`,
    short: () => 'Vous avez dépensé', shortTail: (year, soFar) => `de plus que ce qui est entré, en ${year}${soFar ? ' jusqu’ici' : ''}.`,
    counted: (months) => (months === 1 ? 'Sur un mois terminé.' : `Sur ${months} mois terminés.`),
    months: 'Mois par mois',
    compared: (months, before) => `Par rapport à ${before}, sur les ${months} mois communs aux deux années`,
    nothingToCompare: 'Il n’y a encore rien à comparer : il faut trois mois présents dans les deux années.',
    unsorted: (amount) => `${chf(amount)} des mois comparés ne sont encore dans aucune catégorie, cela peut donc encore changer.`,
    nothingChanged: (before) => `Peu de choses ont changé par rapport à ${before}.`,
    was: (actual, before, prior) => `${chf(actual)}, contre ${chf(prior)} en ${before}`,
    worth: 'Ce qui en valait la peine', worthAside: 'Commerces que vous avez notés tous les deux', worthNone: 'Dans les bilans de cette année, aucun commerce n’a assez de réponses de vous deux.',
    saved: 'Ce que vous avez économisé', cameIn: 'Entré', wentOut: 'Dépensé', stayed: 'Resté', missing: 'Manqué',
    proven: (amount, year) => `Les essais terminés en ${year} ont prouvé ${chf(amount)} d’économies. C’est autant de dépensé en moins, pas de l’argent en plus.`,
    provenNone: (year) => `Aucun essai terminé en ${year} n’a prouvé d’économie.`,
    tagsAside: 'Dépenses partagées',
    empty: { title: 'Pas encore d’année à revoir', body: 'Importez un fichier de la banque. Dès qu’un de ses mois est terminé, l’année s’affiche ici.' },
  },
  overview: {
    kept: 'Il vous est resté', short: 'Il vous a manqué', keptSoFar: 'Pour l’instant, il vous reste', shortSoFar: 'Pour l’instant, il vous manque',
    inMonth: (month, difference) => {
      const place = `en ${monthName(month)}`
      if (difference === null) return `${place}.`
      if (Math.abs(difference) < 2000) return `${place}, à peu près comme d’habitude.`
      return `${place}, ${abs(difference)} de ${difference > 0 ? 'plus' : 'moins'} que d’habitude.`
    },
    soFar: (month) => `en ${monthName(month)}. Le mois n’est pas encore fini.`,
    mayHide: 'Les dépenses cachées ne sont peut-être pas comprises.',
    previous: (month) => `Aller à ${monthYear(month)}`, next: (month) => `Aller à ${monthYear(month)}`,
    keys: 'Les flèches gauche et droite passent d’un mois à l’autre.',
    chartTitle: 'Ce qui reste, mois par mois',
    square: (amount) => `Un carré vaut ${chf(amount)}.`,
    usual: (amount) => `La ligne pointillée montre l’habituel : ${chf(amount)}.`,
    chartText: (months) => `Ce qui reste chaque mois. ${months.map((m) => `${capital(monthYear(m.month))} : ${chf(m.kept)}`).join('. ')}.`,
    spent: 'Où c’est parti', spentTotal: (amount) => `${chf(amount)} dépensés`,
    fixed: 'Fixe', flexible: 'Flexible', unsorted: 'Pas encore classé', private: 'Privé',
    goal: 'Votre objectif ce mois',
    invested: (invested, kept) => (invested < 0 ? `${abs(invested)} proviennent de vos placements. Ce n’est pas un revenu.` : invested <= kept ? `Dont ${chf(invested)} placés.` : `${chf(invested)} sont allés dans des placements. Ce n’est pas une dépense.`),
    double: {
      title: 'Débité deux fois ?', lead: 'Même commerce, même montant, en l’espace de trois jours. Deux billets pour deux personnes donnent la même chose.',
      row: (amount, first, second) => `${chfExact(amount)} ${first === second ? `deux fois le ${day(first)}` : `le ${first.slice(0, 7) === second.slice(0, 7) ? (first.endsWith('-01') ? '1er' : Number(first.slice(8))) : day(first)} et le ${day(second)}`}`,
      fine: 'Les deux sont justes', claim: 'Demander le remboursement', waiting: (amount) => `Vous attendez ${chfExact(amount)} en retour. Ceci disparaît dès que le remboursement est importé.`, settled: 'C’est réglé',
      saidFine: 'Bien. Les deux débits restent.', saidClaimed: (name) => `C’est noté. Écris à ${name}, et ceci reste ici jusqu’au remboursement.`,
    },
    changed: 'Ce qui a changé', nothingChanged: 'Rien de particulier. Un mois comme les autres.',
    tooEarly: 'Après trois mois, il y a de quoi comparer.',
    usualTick: 'Montant habituel',
    allRows: 'Toutes les écritures de ce mois',
    more: (n) => `Afficher ${n} plus petites`, fewer: 'Afficher moins',
    privateOpen: (mine, partner) =>
      mine === 0
        ? `Quand vous aurez terminé le bilan tous les deux, un total privé ${de(partner)} s’ajoutera peut-être à ce mois.`
        : `Tes dépenses privées sont de ${chf(mine)}. ${partner} verra ce seul chiffre quand vous aurez terminé le bilan tous les deux.`,
    privateClosed: (mine, partner, name) =>
      mine === 0 && partner === 0
        ? 'Personne n’a eu de dépenses privées.'
        : `Les dépenses privées sont dans les totaux : ${list([...(mine ? [`${chf(mine)} de ta part`] : []), ...(partner ? [`${chf(partner)} de la part ${de(name)}`] : [])])}.`,
    empty: { title: 'Commence par un fichier de ta banque', body: 'Dépose ici un export de ta banque, et ton premier mois apparaît.' },
  },
  change: {
    amount: (difference) => `${abs(difference)} de ${difference > 0 ? 'plus' : 'moins'}`,
    reason: (r: ChangeReason): string => {
      switch (r.type) {
        case 'new-merchant': return `${r.merchantName} est nouveau ce mois : ${chf(r.amount)}.`
        case 'merchant-more': return `Surtout ${r.merchantName}, ${chf(r.amount)} de plus que d’habitude.`
        case 'merchant-less': return `Surtout ${r.merchantName}, ${chf(r.amount)} de moins que d’habitude.`
        case 'merchant-gone': return `Rien chez ${r.merchantName} ce mois.`
        case 'more-often': return r.count > r.usualCount ? `${count(r.count, 'achat', 'achats')} au lieu de ${r.usualCount} d’habitude.` : 'Autant d’achats que d’habitude, mais plus gros.'
        case 'less-often': return r.count < r.usualCount ? `${count(r.count, 'achat', 'achats')} au lieu de ${r.usualCount} d’habitude.` : 'Autant d’achats que d’habitude, mais plus petits.'
        case 'irregular-bill': return `La facture ${BILL[r.interval]} ${de(r.merchantName)} est arrivée : ${chf(r.amount)}.`
        case 'refund': return `${r.merchantName} a remboursé ${chf(r.amount)}.`
      }
    },
  },
  action: {
    text: (a: NextAction, partner: string): string => {
      switch (a.type) {
        case 'import': return `Il manque les fichiers ${de(monthName(a.month))}.`
        case 'review': return `${rows(a.count)} ${a.count === 1 ? 'demande' : 'demandent'} un coup d’œil.`
        case 'check-in': return a.partnerDone ? `${partner} a fini d’évaluer. Ta partie prend environ dix minutes.` : `${Month(a.month)} est terminé. Revenez-y ensemble, en dix minutes environ.`
        case 'waiting': return `Ta partie ${de(monthName(a.month))} est faite. C’est maintenant au tour ${de(partner)}.`
        case 'contract': return `Décidez pour ${a.name} avant le ${day(a.cancelBy)}.`
        case 'suggestion': return a.rise ? `${a.rise.category} : ${chf(a.rise.above)} de plus que d’habitude en ${monthName(a.rise.month)}. Il y a une idée pour ça.rise.` : `Une idée pourrait faire économiser ${chf(a.yearly)} par an.`
        case 'none': return 'Rien à faire. Au mois prochain.'
      }
    },
    button: (a: NextAction): string => {
      switch (a.type) {
        case 'import': return 'Importer des fichiers'
        case 'review': return 'Trier maintenant'
        case 'check-in': return `${a.started ? 'Continuer' : 'Commencer'} le bilan ${de(monthName(a.month))}`
        case 'waiting': return ''
        case 'contract': return 'Voir les contrats'
        case 'suggestion': return 'Voir l’idée'
        case 'none': return ''
      }
    },
  },

  rows: {
    title: 'Écritures', titleIn: (category, period) => (period ? `${category} en ${periodName(period)}` : category),
    search: 'Recherche', searchHint: 'Commerce ou texte', month: 'Mois ou année', category: 'Catégorie', allMonths: 'Tous les mois', wholeYear: (year) => `Toute l’année ${year}`, allCategories: 'Toutes les catégories',
    summary: (n, total, isOneThing) => `${rows(n)}, ${chfExact(total)}${isOneThing ? '' : ' sans les transferts'}`, page: (from, to) => `De ${from} à ${to}`,
    save: 'Enregistrer en CSV', saveHint: 'Pour un tableur ou la déclaration d’impôts. Il contient exactement ces écritures, y compris celles que personne d’autre ne voit.',
    unsorted: 'Pas encore classé',
    show: 'Afficher', types: { spending: 'Dépenses', income: 'Revenus', all: 'Tout' }, where: 'Où c’est parti',
    filters: 'Filtres', moreFilters: 'Plus de filtres', fewerFilters: 'Moins de filtres', clear: 'Effacer tous les filtres', remove: (what) => `Retirer le filtre : ${what}`,
    from: 'Du', to: 'Au', min: 'Au moins', max: 'Au plus', account: 'Compte', allAccounts: 'Tous les comptes', sharedBy: (partner) => `Partagé par ${partner}`,
    order: 'Ordre', newest: 'Les plus récentes d’abord', largest: 'Les plus grandes d’abord',
    anyTag: 'Toutes les étiquettes',
    chips: { tag: (name) => `étiquette ${name}`, from: (d) => `dès le ${d}`, to: (d) => `jusqu’au ${d}`, min: (amount) => `au moins ${amount}`, max: (amount) => `au plus ${amount}` },
    type: { transfer: 'Transfert', 'card-bill': 'Facture de carte, les achats figurent un par un', 'missing-card': 'Carte, détails manquants' },
    split: (n) => `Divisé en ${n}`,
    more: '100 écritures suivantes', newer: '100 écritures précédentes',
    empty: { title: 'Aucune écriture ne correspond', body: 'Essaie un autre mois ou efface la recherche.', action: 'Tout effacer' },
  },
  trends: {
    see: (month) => `Voir ${monthName(month)}`, whatIn: (month) => `Qu’est-ce que c’était en ${monthName(month)} ?`, calm: (n) => `Montrer les ${n} restées pareilles`,
    title: 'Évolution', lead: 'Comment votre argent a bougé, sur les mois terminés.', link: 'Voir toute l’évolution', over: 'Dans le temps',
    period: 'Période', months: (n) => `${n} mois`, missing: 'Il manque un fichier pour ce mois', open: (month) => `Ouvrir ${monthName(month)}`,
    in: 'Entrées', out: 'Sorties', kept: 'Reste', balance: 'Sur vos comptes',
    flow: 'Entrées et sorties', flowHint: 'La colonne montre ce qui est sorti, la ligne au-dessus ce qui est entré. L’écart entre les deux est ce qui est resté.',
    categories: 'Catégorie par catégorie', categoriesHint: 'En vert, les trois derniers mois. Dessous, la différence avec les mois d’avant. Chaque image a sa propre échelle.',
    order: 'Ordre', largest: 'Les plus grandes', changed: 'Les plus changées', all: 'Toutes les catégories',
    average: (amount) => `${chf(amount)} par mois`, averageTail: 'par mois en moyenne', total: (amount, n) => `${chf(amount)} en ${n} mois`,
    change: (by) => `${abs(by)} par mois de ${by > 0 ? 'plus' : 'moins'} qu’avant`, same: 'À peu près comme avant', tooEarly: 'Trop tôt pour comparer',
    monthly: 'Mois par mois', spent: 'Dépensé', compare: 'Comparer avec l’année d’avant', yearBefore: 'Année d’avant', usual: (amount) => `La ligne pointillée montre un mois habituel : ${chf(amount)}.`,
    shops: 'Où vous l’avez dépensé', purchases: (n, each) => `${count(n, 'achat', 'achats')}${n > 1 ? `, environ ${chf(each)} chacun` : ''}`, allRows: 'Toutes les écritures',
    table: 'Afficher en tableau', hideTable: 'Masquer le tableau',
    empty: { title: 'Aucun mois terminé pour l’instant', body: 'Importez un fichier de la banque. Dès qu’un mois est terminé, vous voyez ici comment les choses évoluent.' },
  },
  tags: {
    title: 'Étiquettes', one: 'Étiquette', gone: 'Étiquette supprimée', all: 'Liste', lead: 'Des noms pour ce qui va ensemble, par exemple des vacances. Chacun additionne ce que cela a coûté.',
    new: 'Nouvelle étiquette', createIt: 'Créer l’étiquette', name: 'Nom', shared: (partner) => `Le nom est visible pour vous deux, toi et ${partner}.`, taken: 'Il y a déjà une étiquette de ce nom.',
    search: 'Chercher une étiquette', none: (typed) => `Aucune étiquette ne s’appelle « ${typed} ».`, showAll: (n) => `Voir les ${n}`,
    empty: { title: 'Pas encore d’étiquette', body: 'Après des vacances, donnez un nom à ces jours, par exemple Italie, et voyez ce que tout a coûté.' },
    unused: 'Encore rien', rows: (n) => rows(n),
    days: (from, to) => (from === to ? dayYear(from) : `Du ${firstOf(from, to, calendar)} au ${dayYear(to)}`),
    add: 'Ajouter des dépenses', nothingYet: 'Il n’y a encore rien. Ajoute les dépenses des jours en question.',
    period: {
      from: 'Premier jour', to: 'Dernier jour', pick: 'Choisis le premier et le dernier jour. Tu vois ce qui a été dépensé et tu choisis ce qui en fait partie.', backwards: 'Le dernier jour est avant le premier.',
      nothing: 'Ces jours-là, il n’y a pas de dépense qui manque encore.', more: 'Seules les 500 plus récentes sont ici. Choisis une période plus courte pour tout voir.',
      tickAll: 'Tout cocher', tickNone: 'Tout décocher', anyway: 'Seraient venues de toute façon', anywayHint: 'Des frais fixes, comme le loyer. Coche ce qui en fait partie.',
      add: 'Ajouter', added: (n) => `${rows(n)} ${n === 1 ? 'ajoutée' : 'ajoutées'}.`,
    },
    allOf: (name) => `Tout voir : ${name}`, toAll: 'Toutes les étiquettes',
    rename: 'Renommer', renamed: 'Renommée.', deleteAsk: (name) => `Supprimer ${name} ?`, deleteBody: 'Les écritures restent telles quelles. Seule l’étiquette disparaît.', deleted: (name) => `${name} est supprimée.`,
    addOne: 'Ajouter une étiquette', findOrName: 'Trouver ou créer une étiquette', create: (name) => `Ajouter « ${name} »`, remove: (name) => `Retirer l’étiquette ${name}`,
    added: (name) => `Ajouté à ${name}.`, removed: (name) => `Retiré de ${name}.`, onThis: 'Cette écriture l’a déjà.',
  },

  limits: {
    set: 'Fixer des limites', title: 'Limites', lead: 'Un montant par mois pour les dépenses flexibles, le même pour vous deux. Les dépenses privées ne comptent pas. Un champ vide veut dire aucune limite.',
    usual: (amount) => `D’habitude ${chf(amount)}`, bad: 'Saisis un montant ou laisse le champ vide.', saved: 'Limites enregistrées.',
    of: (name, spent, limit) => `${name} : ${chf(spent)} sur ${chf(limit)}`,
    over: (name, amount) => `${name} : ${amount} au-dessus de la limite`,
  },
  shared: {
    title: 'Entre vous', offTitle: 'Partagez ce que vous payez pour deux',
    offBody: 'Choisissez comment partager, et l’application additionne ce que chaque personne a payé pour deux. Une phrase dit ensuite qui donne combien à qui pour être quittes.', choose: 'Choisir le partage',
    theyOwe: (name) => `${name} te doit`, youOwe: (name) => `Tu dois à ${name}`, even: 'Vous êtes quittes', settle: 'Réglé', iPaid: (name) => `J’ai payé ${name}`, theyPaid: (name) => `${name} m’a payé`,
    stillTheirs: 'Encore à recevoir', stillMine: 'Encore à payer',
    howMuch: (amount) => `Comment on arrive à ${chf(amount)}`, ofShared: 'Ce qui était pour vous deux, après le partage', ofOnly: 'Ce qui était seulement pour l’autre', ofSettled: 'Déjà remboursé',
    paid: 'Ce que vous avez payé pour deux', you: 'Toi', joint: 'Compte commun', none: (day) => `Rien à compter pour l’instant. Ce que vous payez pour deux à partir du ${day} apparaît ici.`,
    notIn: 'Les lignes privées n’y sont pas, ni ce que quelqu’un paie pour soi. Ce qui sort du compte commun est considéré comme payé à deux et ne change donc rien entre vous.',
    settled: 'Déjà réglé', paidYou: (name, amount) => `${name} t’a payé ${chfExact(amount)}`, youPaid: (name, amount) => `Tu as payé ${chfExact(amount)} à ${name}`,
    removeFrom: (day, amount) => `Retirer le règlement de ${chfExact(amount)} du ${day}`, removed: 'Retiré.', noted: 'C’est noté.',
    how: 'Votre partage', half: (day) => `Moitié-moitié, à partir du ${day}.`, bySalary: (day, mine, name, theirs) => `Selon le salaire à partir du ${day} : toi ${mine} %, ${name} ${theirs} %.`,
    since: (day) => `Compté depuis le ${day}.`, change: 'Modifier', changeHow: 'Modifier le partage',
    own: 'Chacun paie pour soi', ownNone: 'Rien. Tout ce que vous dépensez est compté.', ownChange: 'Modifier ce que chacun paie pour soi',
    ownLead: 'Ce que tu coches n’est pas partagé : chacun paie le sien. Cela vaut pour tous les jours, même passés.',
    ownFold: (n) => `Chacun paie pour soi : ${n === 0 ? 'rien' : count(n, 'catégorie', 'catégories')}`,
    first: 'Comment voulez-vous partager ?', both: 'Vous le voyez et le modifiez tous les deux.', way: 'Comment', halfName: 'Moitié-moitié', halfNote: 'Chaque personne paie la moitié.',
    salaryName: 'Selon le salaire', salaryNote: (mine, name, theirs) => `Toi ${mine} %, ${name} ${theirs} %, d’après les salaires sous Prévoir.`,
    salaryMissing: 'Pour cela, les deux salaires doivent figurer sous Prévoir.', toAhead: 'Saisir les salaires',
    from: 'À partir de quel jour', fromFirst: 'Ce qui a été payé avant ce jour ne compte pas.', fromLater: 'Ce qui a été payé avant ce jour reste compté tel quel.',
    raise: (old, now, day) => old === null ? `En enregistrant, ta part est de ${now} % à partir du ${day}.` : `En enregistrant, ta part passe de ${old} % à ${now} % à partir du ${day}.`,
    again: (day) => `À partir du ${day}, tout est recompté de cette façon.`, badDay: 'Choisis un jour jusqu’à aujourd’hui.', saved: 'Enregistré.',
    changedMeanwhile: (isEven) => `Ce qu’il y a entre vous a changé depuis l’ouverture de cette fenêtre. ${isEven ? 'Vous êtes quittes maintenant.' : 'Voici le nouveau montant.'}`,
    settleLead: 'Une fois l’argent remis, note-le ici. L’application ne paie rien.',
    amountFrom: (name) => `Ce que ${name} t’a payé`, amountTo: (name) => `Ce que tu as payé à ${name}`, day: 'Quel jour',
    badAmount: 'Saisis un montant, par exemple 240.', badSettled: (day) => `Choisis un jour entre le ${day} et aujourd’hui.`,
    stop: 'Ne plus partager les frais', stopAsk: 'Ne plus partager les frais ?', stopBody: 'Pour vous deux, cela supprime la façon de partager, ce que chacun paie pour soi et ce qui a été réglé. Vos lignes restent, et aussi pour qui elles étaient.',
    stopIt: 'Ne plus partager', stopped: 'Vous ne partagez plus les frais.',
    whoFor: 'C’est pour qui ?', forBoth: 'Pour deux', onlyMe: 'Seulement pour moi', onlyThem: (name) => `Seulement pour ${name}`,
  },

  row: {
    category: 'Catégorie', split: 'Diviser cette écriture', splitEdit: 'Modifier la division', privacy: 'Qui la voit',
    bankText: 'De la banque', account: 'Compte', date: 'Date',
    all: (n, name) => `Les ${n} de ${name}`, onlyRowChanged: 'Seule cette écriture a changé.',
    onlyThis: 'Seulement celle-ci', always: (name) => `Toujours pour ${name}`,
    ask: (name, category) => `${name} va dans ${category}. Pour cette écriture ou à chaque fois ?`,
    affected: (n) => (n === 0 ? 'Les écritures passées ne changent pas. Les nouvelles se classeront toutes seules.' : `${count(n, 'écriture passée changera', 'écritures passées changeront')} aussi. Les nouvelles se classeront toutes seules.`),
    amounts: 'Seulement pour des montants semblables', amountsHint: (from, to) => `${chf(from)} à ${chf(to)}`,
    changed: (n, category) => (n === 1 ? `Déplacée dans ${category}.` : `${n} écritures déplacées dans ${category}.`),
    notCardBill: 'Ce n’est pas une facture de carte', paysCard: 'Elle paie une carte de crédit', paysCardDone: 'Marquée comme facture de carte. Elle n’est plus visible que pour toi.',
    markTransfer: 'C’est un transfert', notTransfer: 'Ce n’est pas un transfert',
    transferNote: 'De l’argent entre vos propres comptes. Il ne compte ni comme revenu ni comme dépense.',
    cardNote: 'Cette facture paie des achats qui figurent déjà un par un, elle n’est donc pas comptée une deuxième fois.',
    missingCardNote: 'La carte de cette facture n’a jamais été importée. D’ici là, la facture compte comme dépense.',
    shared: 'Ceci est sur un compte commun, vous le voyez donc tous les deux.',
    theirs: (name) => `Seulement ${name} peut changer qui voit cette écriture.`,
    marked: 'Marquée comme transfert.', unmarked: 'De nouveau une écriture ordinaire.',
  },
  privacy: {
    level: { SHARED: 'Partagé', TOTAL_ONLY: 'Total seul', HIDDEN: 'Caché' },
    explain: (level: Visibility, partner) =>
      level === 'SHARED' ? `${partner} voit tout.` : level === 'TOTAL_ONLY' ? `${partner} voit un seul total privé pour le mois, après le bilan.` : `${partner} ne voit rien.`,
    done: (level, partner) => (level === 'SHARED' ? `${partner} peut de nouveau voir ceci.` : level === 'TOTAL_ONLY' ? 'Seul le montant s’ajoute à ton total privé.' : `Caché pour ${partner}.`),
    mark: { TOTAL_ONLY: 'Total seul', HIDDEN: 'Caché, personne d’autre ne le voit' },
  },
  split: {
    title: (name) => `Diviser ${name}`, part: (n) => `Partie ${n}`, amount: 'Montant', category: 'Catégorie',
    rest: 'Le reste', restHint: 'Le reste prend ce qui manque, le compte est donc toujours juste.', add: 'Ajouter une partie', removePart: (n) => `Retirer la partie ${n}`,
    tooMuch: (over) => `C’est ${chfExact(over)} de trop. Diminue une partie.`, pick: 'Choisir une catégorie', save: 'Enregistrer la division', saved: 'Division enregistrée.',
    of: (total) => `sur ${chfExact(total)}`, unreadable: 'Saisis un montant comme 12.50.',
  },

  import: {
    title: 'Importer', lead: 'Exporte un fichier de ta banque et dépose-le n’importe où sur cette page.', leadTouch: 'Exporte un fichier de ta banque, puis choisis-le ici.',
    formats: 'camt.053 (XML) ou CSV, 10 Mo chacun au maximum. Les fichiers sont lus, jamais gardés.',
    choose: 'Choisir des fichiers', another: 'Ajouter un fichier', drop: 'Lâche-les. Le reste se passe ici.', reading: 'Lecture de tes fichiers',
    fileReady: (n, fresh) => (fresh === 0 ? (n === 1 ? 'L’écriture est déjà là.' : `Les ${n} écritures sont déjà là.`) : fresh === n ? `${rows(n)}, ${n === 1 ? 'nouvelle' : 'toutes nouvelles'}.` : `${rows(n)}, dont ${count(fresh, 'nouvelle', 'nouvelles')}.`),
    period: (from, to) => `${from.slice(0, 4) === to.slice(0, 4) ? day(from) : dayYear(from)} au ${dayYear(to)}`,
    skipped: (n) => `${count(n, 'ligne laissée', 'lignes laissées')} de côté : en attente, ou sans date ni montant.`,
    foreign: (n) => `${rows(n)} dans une autre monnaie ${n === 1 ? 'laissée' : 'laissées'} de côté. Il n’y a pas de taux de change ici pour les additionner.`,
    seen: 'Tu as déjà importé exactement ce fichier.',
    whichAccount: 'De quel compte vient ce fichier ?', newAccount: 'Un nouveau compte', accountName: 'Nom', accountKind: 'Type', accountOwner: 'À qui est-il ?',
    chooseKind: 'Choisis une réponse.',
    kinds: { BANK: 'Compte bancaire', CARD: 'Carte de crédit', SAVINGS: 'Compte d’épargne' }, owners: { me: 'À moi', both: 'À nous deux' }, createAccount: 'Ajouter le compte',
    accountExists: 'Ce compte n’a pas pu être ajouté. Vérifie le nom et réessaie.',
    removeFile: (name) => `Laisser ${name} de côté`,
    problems: {
      'unsafe-xml': 'Ce fichier contient des instructions dont aucun relevé n’a besoin. Il n’a donc pas été ouvert. Télécharge-le de nouveau auprès de ta banque.',
      'broken-xml': 'Ce fichier est endommagé. Télécharge-le de nouveau auprès de ta banque.',
      'not-camt053': 'C’est du XML, mais pas un relevé camt.053. Cherche « camt.053 » dans les options d’export de ta banque.',
      'no-rows': 'Aucune écriture trouvée. Vérifie les colonnes ou exporte une période plus longue.',
      'too-large': 'Ce fichier dépasse 10 Mo. Exporte une période plus courte.',
      'unknown-format': 'Ce n’est ni du camt.053 ni du CSV. Choisis un de ces formats dans l’export de ta banque.',
      'iban-mismatch': 'Ce relevé appartient à un autre compte. Choisis le bon ou ajoute-le.',
    },
    preview: 'Ce qui va se passer',
    counts: {
      fresh: ['nouvelle écriture', 'nouvelles écritures'], known: ['déjà là, reste telle quelle', 'déjà là, restent telles quelles'],
      transfers: ['transfert ou facture de carte', 'transferts et factures de carte'], sorted: ['classée pour toi', 'classées pour toi'], review: ['demande un coup d’œil', 'demandent un coup d’œil'],
    },
    button: (n) => `Importer ${rows(n)}`, nothing: 'Il n’y a rien de nouveau dans ces fichiers.', nothingAction: 'Retour à ton mois',
    waiting: 'Réponds d’abord à la question ci-dessus.',
    done: (n) => `${count(n, 'écriture importée', 'écritures importées')}.`, doneSorted: (sorted, transfers) => `${count(sorted, 'classée toute seule', 'classées toutes seules')}${transfers ? `, ${count(transfers, 'transfert trouvé', 'transferts trouvés')}` : ''}.`,
    toReview: (n) => `Trier ${rows(n)}`, allSorted: 'Tout est classé.', toMonth: (month) => `Voir ${monthName(month)}`, undo: 'Retirer cet import', undone: 'Import retiré. Tout est comme avant.',
    history: 'Imports précédents', historyRow: (fresh, account) => (fresh ? `${rows(fresh)} dans ${account}` : `Rien de nouveau pour ${account}`), wasUndone: 'Retiré',
    undoOne: (name) => `Retirer l’import ${de(name)}`,
    confirmTitle: 'Retirer cet import ?', confirmBody: (n) => `${count(n, 'écriture disparaîtra', 'écritures disparaîtront')}, avec tout ce que tu y as classé et divisé. Si un fichier plus récent contenait les mêmes écritures, importe-le de nouveau pour les récupérer.`, confirm: 'Retirer l’import',
  },
  mapping: {
    purchases: 'Est-ce que ce sont des achats ?', purchasesLead: 'Presque tous les montants de ce fichier sont des entrées.', purchasesYes: 'Oui, je les ai payés', purchasesNo: 'Non, je les ai reçus', paid: 'payé', received: 'reçu',
    title: 'Est-ce que c’est juste ?', lead: 'Voici les premières écritures de ton fichier. Tu ne vérifies cela qu’une fois par compte.',
    titleOpen: 'Ce fichier a besoin d’un peu d’aide', leadOpen: 'Réponds ci-dessous à ce qui manque. Tu ne le fais qu’une fois par compte.',
    fix: 'Quelque chose ne va pas', leftOut: 'Toutes les autres colonnes du fichier sont laissées de côté. Il n’en faut pas plus.',
    date: 'Quelle date compte ?', dateHint: 'La date de comptabilisation, s’il y en a plusieurs.',
    name: 'Où se trouve le commerce ou la personne ?', nameHint: 'Les écritures sont classées d’après ce nom.',
    details: 'Que veux-tu garder d’autre ?', detailsHint: 'Tu pourras le lire et y chercher plus tard. Cela ne change jamais le nom.',
    money: 'Comment le fichier montre-t-il les montants ?', oneColumn: 'Une colonne', twoColumns: 'Sorties et entrées à part', amount: 'Montant', out: 'Sorties', in: 'Entrées',
    choose: 'À choisir', absent: 'Pas dans ce fichier', example: (name, example) => (example ? `${name} : ${example}` : `${name} (vide)`),
    more: 'Réglages du fichier', currency: 'Monnaie', reference: 'Référence bancaire', referenceHint: 'Aide à reconnaître les écritures qui sont déjà là.',
    column: (name, n) => name || `Colonne ${n}`,
    delimiter: 'Séparées par', delimiters: { ';': 'Point-virgule', ',': 'Virgule', '\t': 'Tabulation', '|': 'Barre' },
    encoding: 'Caractères', encodings: { 'utf-8': 'Moderne (UTF-8)', 'windows-1252': 'Plus ancien (Windows)' }, dateFormat: 'Format des dates', headerRow: 'Les noms des colonnes sont à la ligne',
    inverted: 'Les achats sont positifs dans ce fichier', use: 'Oui, c’est juste', useOpen: 'Continuer avec ces écritures', change: 'Vérifier les colonnes',
    missing: { date: 'Il manque encore la date.', text: 'Il manque encore le commerce ou la personne.', amount: 'Il manque encore le montant.' },
    good: (good, all) => (good === all ? `Les ${all} écritures sont lisibles.` : `${good} lignes sur ${all} sont des écritures. Les autres sont laissées de côté, par exemple les totaux.`), none: 'Aucune écriture n’est encore lisible. Vérifie la date et le montant.',
  },

  review: {
    title: 'Trier', left: (n) => `encore ${n}`, group: (n, total) => `${rows(n)}, ${chfExact(total)}`,
    question: 'C’était quoi ?', accept: (category) => `Accepter ${category}`, pick: 'Choisir une catégorie', otherLabel: 'Toutes les catégories', more: 'Plus précis', parts: 'Plus précisément, si tu veux',
    always: (name) => `Retenir pour ${name}`, alwaysHint: (past) => (past ? `Change aussi ${count(past, 'écriture passée', 'écritures passées')}.` : 'La prochaine fois, cela se classe tout seul.'),
    apartHint: 'L’une d’elles est autre chose ? Choisis-la.', apart: (n) => `${rows(n)} avec une catégorie à part.`, acceptApart: 'Accepter', onlyRow: (date, amount) => `Seulement pour ${day(date)}, ${chfExact(amount)}`, withOthers: 'Comme les autres',
    split: 'Diviser', privacy: 'Confidentialité', transfer: 'C’est un transfert', undo: 'Annuler', help: 'Touches', skip: 'Plus tard', actions: 'Plus pour ce groupe',
    progress: (done, total) => `${done} écritures sur ${total} terminées`,
    transferQuestion: 'Laquelle est l’autre moitié ?', transferLead: (amount) => `${chfExact(amount)} ont quitté un compte et sont arrivés sur un autre. Deux entrées correspondent.`, noneOfThese: 'Aucune des deux',
    checking: 'Enregistrement, et un dernier coup d’œil.', endTitle: 'Tout est classé.', endBody: (n, seconds) => `${rows(n)} en ${seconds < 90 ? count(Math.max(1, seconds), 'seconde', 'secondes') : count(Math.round(seconds / 60), 'minute', 'minutes')}.`,
    endRules: (n) => (n ? `${count(n, 'commerce se classera tout seul', 'commerces se classeront tout seuls')} dès maintenant.` : ''), endMonth: (month) => `Voir ${monthName(month)}`,
    skippedTitle: (n) => `${rows(n)} pour plus tard.`, again: 'Les voir maintenant',
    empty: { title: 'Rien à trier.', body: 'Chaque écriture a sa place. Les nouvelles apparaissent ici après un import.', first: 'Importe ton premier fichier, et ce que l’app ne sait pas classer apparaît ici.' },
    keysTitle: 'Touches', keys: [['1 – 6', 'Choisir une catégorie'], ['Enter', 'Accepter'], ['C', 'Toutes les catégories, avec recherche'], ['↑ ↓', 'Passer d’une catégorie à l’autre'], ['← →', 'Précédente ou plus tard'], ['A', 'Retenir pour ce commerce, ou non'], ['S', 'Diviser'], ['P', 'Confidentialité'], ['T', 'Ajouter une étiquette'], ['U', 'Annuler'], ['?', 'Cette liste']],
  },

  bills: {
    title: 'Factures et contrats',
    reserve: 'Mettez de côté',
    reserveBody: (start) => (start > 0 ? `par mois, et commencez avec ${chf(start)} en réserve.` : 'par mois.'),
    reserveWhy: 'Ainsi, chaque facture irrégulière des 12 prochains mois est couverte quand elle arrive.',
    noReserve: 'Pas de facture irrégulière en vue', noReserveBody: 'Dès que vous confirmez ci-dessous des factures annuelles, semestrielles ou trimestrielles, vous voyez ici combien mettre de côté.',
    timeline: 'Quand arrivent les factures irrégulières', timelineText: (items) => items.map((i) => `${i.name}, ${chf(i.amount)}, ${dayYear(i.date)}`).join('. ') + '.',
    found: 'Est-ce que ce sont des factures régulières ?', foundLead: 'On dirait bien. Rien ne compte tant que tu ne l’as pas dit.', yes: 'Oui, c’est ça', no: 'Non', confirmed: (n) => `${n} est sur la liste.`, dismissed: (n) => `${n} ne reviendra plus.`,
    subscriptions: 'Abonnements', subscriptionsTotal: (yearly) => `${chf(yearly)} par an`, regular: 'Autres factures régulières',
    aYear: 'par an', each: (amount, i) => `${chfExact(amount)} ${PER[i]}`, about: (amount, i) => `environ ${chf(amount)} ${PER[i]}`,
    increase: (from, to, date) => `Passé de ${chfExact(from)} à ${chfExact(to)} en ${monthName(date)}`,
    ended: (date) => `Peut-être terminé. Vu pour la dernière fois le ${day(date)}`, next: (date) => `Prochaine\u00a0: ${day(date)}`,
    worth: 'En vaut encore la peine ?', answers: ['Non', 'Bof', 'Oui'], worthMine: (a) => `Tu as dit ${a.toLowerCase()}`, worthBoth: (a, partner, b) => (a === b ? `Vous avez dit ${a.toLowerCase()} tous les deux` : `Tu as dit ${a.toLowerCase()}, ${partner} a dit ${b.toLowerCase()}`), changeAnswer: 'Changer',
    notABill: 'Pas une facture', tidy: 'Quelque chose ici n’est pas une facture', tidyDone: 'Terminé',
    contracts: 'Contrats', addContract: 'Ajouter un contrat', noContracts: 'Ajoute un contrat, et l’app te rappelle son délai 60, 30 et 7 jours avant.',
    cancelBy: (by, end) => `Résilier avant le ${day(by)} pour partir en ${monthName(end)}`, renews: 'Se termine ou se renouvelle le', daysLeft: (n) => (n === 0 ? 'Dernier jour' : `Encore ${count(n, 'jour', 'jours')}`),
    tooLate: (end) => `Le délai est passé. Il continue après le ${dayYear(end)}`, waiting: (d) => (d ? `Résilié. Clos quand plus rien n’est débité vers le ${day(d)}` : 'Résilié. Relie-le à une facture pour voir quand les paiements s’arrêtent'), charged: (d) => `Résilié, mais débité de nouveau le ${day(d)}`, over: 'Résilié, et les paiements se sont arrêtés',
    letter: 'Écrire la lettre',
    letterDialog: {
      title: (name) => `Résilier ${name}`, lead: (by) => `Envoie-la en recommandé, au plus tard le ${dayYear(by)}.`, language: 'Langue', text: 'Lettre', hint: 'Complète ce qui est entre crochets. Rien n’est enregistré ici.',
      copy: 'Copier', copied: 'Copié.', copyFailed: 'Le navigateur n’a pas permis de copier. Sélectionne le texte et copie-le toi-même.', print: 'Imprimer', sent: 'Je l’ai envoyée',
    },
    markCancelled: 'Je l’ai résilié', unmark: 'Finalement pas résilié', edit: 'Modifier', editTitle: 'Modifier le contrat', name: 'De quoi s’agit-il ?', notice: 'Délai de résiliation', noticeUnit: 'Jours ou mois', days: 'jours', months: 'mois', linked: 'Payé avec', notLinked: 'Aucune facture', delivery: 'Sept jours pour la lettre sont déjà compris.', removed: 'Contrat retiré.', saved: 'Contrat enregistré.', deadlinePreview: (by) => `Résilier avant le ${dayYear(by)}.`,
    empty: { title: 'Pas encore de factures régulières', body: 'Après trois mois de données, les factures qui se répètent apparaissent ici toutes seules. Vous voyez alors combien mettre de côté pour les grosses.' },
  },

  savings: {
    title: 'Épargne', measured: 'Économies mesurées jusqu’ici', nothing: 'Rien de mesuré pour l’instant', nothingBody: 'Essayez un changement pendant trois mois. Ensuite, vous voyez ici ce qui est vraiment resté.', body: (n) => `grâce à ${count(n, 'essai qui a marché', 'essais qui ont marché')}. Ce qui a coûté plus ailleurs est déduit.`,
    running: (done) => (done === 0 ? 'Vient de commencer' : `${done} mois sur 3 terminés`), since: (from) => `depuis ${monthYear(from)}`, period: (from, to) => (from === to ? capital(monthYear(from)) : `De ${monthName(from)} à ${monthYear(to)}`),
    baseline: (amount) => `habituel ${bare(amount)}`, gross: (c) => `Moins dépensé pour ${c}`, moreSpent: (c) => `Plus dépensé pour ${c}`, shifted: (c) => `Déplacé vers ${c}`, net: 'Vraiment économisé', netSoFar: 'Économisé jusqu’ici', netFailed: 'Ce qui reste à la fin',
    verdict: (outcome, gross, shifted, top, below) => {
      if (outcome === 'proven') return `Ça a marché. ${below === 3 ? 'Les trois mois' : 'Deux mois sur trois'} sont restés sous l’habituel.`
      if (outcome === 'not-proven') return shifted > 0 && top && shifted * 2 > gross ? `Ça n’a pas tenu. ${top} en a absorbé ${shifted >= gross ? 'la totalité' : 'la plus grande partie'}.` : 'Ça n’a pas tenu. C’est bon à savoir.'
      return ''
    },
    watched: (names) => (names.length ? `L’app observe aussi ${list(names)}, au cas où l’argent s’y déplacerait.` : 'Aucune autre catégorie n’est observée.'),
    chartText: (points, baseline) => `${baseline === null ? '' : `Habituel : ${chf(baseline)}. `}${points.map((p) => `${capital(monthYear(p.month))} : ${chf(p.actual)}`).join('. ')}.`,
    unusual: (month) => `${Month(month)} était inhabituel, ne pas le compter`, stop: 'Arrêter', stopped: 'Arrêté avant la fin', tooEarly: 'Pas assez de mois avant le début pour comparer.', monthsMenu: 'Ne pas compter un mois',
    ideas: 'Idées', noIdeas: 'Pas d’idée pour l’instant. C’est bon signe.', ideasLater: 'Les idées viennent de vos propres écritures, dès qu’il y a trois mois complets.', tryIt: 'Essayer', notForUs: 'Pas pour nous', declined: 'Écarté pour six mois.', yearly: (amount) => `${chf(amount)} par an`,
    suggestion: (s: Suggestion) => {
      switch (s.type) {
        case 'unloved-subscription': return { title: `Laisser tomber ${s.merchantName}`, reason: `Vous avez dit tous les deux que cela ne vaut pas ${chfExact(s.perPayment)} ${PER[s.interval]}.` }
        case 'price-increase': return { title: `Se demander si ${s.merchantName} en vaut encore la peine`, reason: `Le prix est passé de ${chfExact(s.from)} à ${chfExact(s.to)} en ${monthName(s.date)}.` }
        case 'category-up': return { title: `Ramener ${s.categoryName} à la normale`, reason: `${chf(s.actual)} en ${monthName(s.month)}, d’habitude ${chf(s.usual)}. C’est la différence si chaque mois était ainsi.` }
        case 'small-purchases': return { title: `Se passer plus souvent ${de(s.merchantName)}`, reason: `Environ ${s.perMonth} visites par mois à ${chfExact(s.average)}, et personne n’a trouvé que ça valait la peine.` }
      }
    },
    startTitle: 'Essayer pendant trois mois', what: 'Qu’allez-vous faire autrement ?', where: 'Quelle catégorie doit diminuer ?', watch: 'Où l’argent pourrait-il aller à la place ?', watchHint: 'Si ces catégories augmentent, c’est déduit de l’économie.', start: (month) => `Commencer en ${monthName(month)}`, started: 'C’est parti. Vous verrez le premier résultat après un mois complet.', own: 'Essayer votre propre idée',
    past: 'Ce que vous avez essayé', measureNote: 'Comparé à votre mois habituel : la valeur du milieu des six mois précédents.', goals: 'Vous économisez pour quelque chose ? Objectifs d’épargne', watchMore: 'Ajouter une autre',
  },

  checkIn: {
    title: (month) => `Bilan ${de(monthName(month))}`, leave: 'Finir plus tard', steps: { import: 'Importer', review: 'Trier', rate: 'Évaluer', results: 'Résultat', goal: 'Objectif', done: 'Terminé' }, stepOf: (n, name) => `Étape ${n} sur 5 : ${name}`,
    importTitle: (month) => `Tout le mois ${de(monthName(month))} est-il là ?`, through: (d) => (d ? `jusqu’au ${day(d)}` : 'encore rien'), complete: 'Complet', incomplete: 'Il manque quelques jours', addFiles: 'Ajouter des fichiers', importDone: 'Tout est là', importAnyway: 'Continuer sans',
    reviewTitle: (n) => (n ? `${rows(n)} ${n === 1 ? 'demande' : 'demandent'} un coup d’œil` : 'Tout est classé'), reviewStart: 'Classer maintenant', reviewWhy: 'Les chiffres du mois seront alors justes.', reviewNothing: 'Rien à faire ici.', reviewLater: 'Plus tard', next: 'Suivant',
    rateTitle: 'Ça valait la peine ?', rateOf: (n, total) => `${n} sur ${total}`, answers: [['Oui', 'Je le rachèterais'], ['Bof', 'C’était correct'], ['Non', 'J’aurais pu m’en passer']], rateSecret: (partner) => `${partner} ne voit tes réponses qu’après avoir évalué les mêmes achats.`, rateFinish: 'Terminer l’évaluation', rateFinishBody: 'Tu peux encore revenir en arrière et changer une réponse. Ensuite, elles sont définitives.', rateDone: 'C’était le dernier.', rateNone: 'Il n’y a rien à évaluer ce mois.',
    waitingTitle: (partner) => `C’est maintenant au tour ${de(partner)}.`, waitingBody: (partner, started) => (started ? `${partner} a commencé. Dès que vous aurez terminé tous les deux, le résultat s’ouvre ici.` : `Dès que ${partner} aura aussi évalué, le résultat s’ouvre ici. D’ici là, tes réponses restent chez toi.`), waitingAction: 'Retour à ton mois', waitingCheck: 'Regarder de nouveau', resultsKept: (kept, month) => (kept >= 0 ? `Il vous est resté ${chf(kept)} en ${monthName(month)}.` : `Il vous a manqué ${abs(kept)} en ${monthName(month)}.`),
    agreeYes: 'Ça valait la peine pour les deux', agreeNo: 'Ça ne valait la peine pour personne', agreeMeh: 'Correct pour les deux', differ: (names) => `Vous n’êtes pas du même avis sur ${list(names)}.`, talk: 'À discuter', answer: ['Non', 'Bof', 'Oui'], you: 'Toi', agreement: (same, all) => `Vous êtes d’accord sur ${same} achats sur ${all}.`,
    verdict: { cut: 'Personne n’y tient. Un bon endroit pour réduire.', keep: 'Vous adorez tous les deux. N’y touchez pas.', talk: 'Vous voyez cela différemment.' }, verdictsTitle: 'Sur tous vos bilans',
    toGoal: 'Choisir un objectif', seeResults: 'Revoir le résultat', goalTitle: 'Une chose pour le mois prochain', goalLead: 'Choisissez-en une. Plusieurs à la fois, ça marche rarement.', goalOwn: 'Votre propre idée', goalAgain: 'Garder celui du mois passé', goalOwnHint: 'Par exemple : cuisiner le dimanche', goalSave: 'En faire notre objectif', goalSaved: (partner, mine) => (mine ? 'Ton objectif' : `${partner} a choisi cet objectif`), goalKeep: 'Bien, on fait ça', goalChange: 'En choisir un autre', goalNone: 'Terminer sans objectif',
    doneTitle: (month) => `${Month(month)}, c’est fait.`, doneBody: (goal) => (goal ? `Votre objectif : ${goal}.` : 'Au mois prochain.'), doneAction: 'Retour à ton mois',
  },

  ahead: {
    tab: 'Prévision', title: 'Les 12 prochains mois', lead: 'Ce qui entre, ce qui sort et ce qui grandit, si tout continue ainsi.', form: 'Ce que vous savez', result: 'À quoi s’attendre', details: 'En détail',
    salary: (name) => `Salaire net, ${name}`, payments: (name) => `Versements par an, ${name}`, use: (amount, from) => `Prendre ${chf(amount)} ${de(from)}`,
    other: 'Autres revenus par mois', otherHint: 'Allocations familiales, loyers, petit travail à côté.', spending: 'Un mois habituel coûte',
    spendingUsual: (amount, months) => `Vide compte comme d’habitude : ${chf(amount)}, ${months === 1 ? 'comme votre dernier mois' : `la valeur médiane de vos ${months} derniers mois`}, sans les factures annuelles.`,
    spendingNeeded: 'Un chiffre approximatif suffit. Après le premier import, l’app le connaît.',
    balance: 'Sur vos comptes aujourd’hui', balanceHint: 'Tous les comptes ensemble, avec les placements si vous voulez.', balanceDate: (d) => `État au ${dayYear(d)}. À remettre à jour de temps en temps.`,
    shared: 'Vous voyez et modifiez ces chiffres tous les deux.', saved: 'Enregistré pour vous deux.', unreadable: 'Saisis un montant comme 5400.',
    keep: 'Dans un an, il vous reste', lose: 'Dans un an, il vous manque', have: 'Dans un an, vous avez',
    more: (kept) => (kept === 0 ? 'comme aujourd’hui.' : `${abs(kept)} de ${kept > 0 ? 'plus' : 'moins'} qu’aujourd’hui.`),
    fromImports: 'Avec le revenu habituel de vos imports. Saisissez vos salaires pour plus de précision, aussi pour un 13e salaire.', missing: (name) => `Rien n’est saisi pour ${name}, donc aucun revenu n’est compté.`,
    chart: 'Sur vos comptes à la fin de chaque mois', chartKept: 'Ce qui vous est resté à la fin de chaque mois',
    chartText: (months) => `${months.map((m) => `${capital(monthYear(m.month))} : ${chf(m.balance)}`).join('. ')}.`,
    year: 'Toute l’année', comesIn: 'Entrées', goesOut: 'Sorties', leftOver: 'Reste', goesOn: 'Si tout continue ainsi', inYears: (n) => (n === 1 ? 'Dans 1 an' : `Dans ${n} ans`),
    noGuess: 'Sans intérêts, sans gains sur les placements et sans hausse des prix. Ce serait deviner.',
    months: 'Mois par mois', month: 'Mois', in: 'Entrées', out: 'Sorties', left: 'Reste', bare,
    billsNote: 'Les factures annuelles sont dans leur mois dès que vous les avez confirmées.', billsLink: 'Aller aux factures',
    empty: 'Saisissez un salaire et ce que coûte un mois habituel.', emptySalary: 'Saisissez un salaire.', emptyBody: 'Vous voyez alors ici ce qu’apportent les 12 prochains mois. Après votre premier import, l’app complète ce qui est habituel.',
  },

  goals: {
    tab: 'Objectifs', title: 'Objectifs d’épargne', lead: 'Ce pour quoi vous voulez mettre de l’argent de côté, et si ça passe.',
    add: 'Ajouter un objectif d’épargne', change: 'Modifier l’objectif d’épargne', both: 'Vous le voyez et le modifiez tous les deux.',
    name: 'C’est pour quoi ?', amount: 'Combien ça coûte', putAside: 'Déjà mis de côté', putAsideHint: 'Un champ vide compte comme zéro.', unreadable: 'Saisis un montant, par exemple 3000.', tooSmall: 'Saisis plus de 0.', negative: 'Saisis 0 ou plus.', tooLarge: (most) => `Saisis au maximum ${chf(most)}.`,
    by: 'D’ici la fin de', month: 'Mois', year: 'Année',
    of: (putAside, amount) => `${chf(putAside)} sur ${chf(amount)}`, until: (month) => `d’ici fin ${monthYear(month)}`,
    reached: 'Tout est mis de côté.', past: (missing) => `Il manque encore ${chf(missing)}, et il ne reste aucun mois entier.`,
    perMonth: (amount) => `Mettez ${chf(amount)} de côté par mois.`, enough: (amount) => `Ça passe : mettez ${chf(amount)} de côté par mois.`,
    later: (amount, month) => `Pas à temps : il faut ${chf(amount)} par mois, et avec ce qui reste vous n’y arrivez qu’à fin ${monthYear(month)}.`,
    never: (amount) => `Pas en vue : il faut ${chf(amount)} par mois, et ce qui reste n’y suffit pas, même en dix ans.`,
    measured: (from) => `Ce qui compte, c’est ce qui reste d’après la prévision, à partir de ${monthYear(from)}. Ce qu’il y a aujourd’hui sur vos comptes ne compte pas.`,
    order: 'Les objectifs dont le mois est le plus proche passent d’abord.', noForecast: 'Pour voir si ça passe, indiquez ce que vous gagnez et dépensez.', toForecast: 'Aller à la prévision',
    empty: 'Rien à épargner pour l’instant.', emptyBody: 'Ajoutez un objectif d’épargne et voyez combien mettre de côté chaque mois.',
    added: 'Objectif d’épargne ajouté.', saved: 'Objectif d’épargne enregistré.', deleted: 'Objectif d’épargne supprimé.', inMonth: (name) => `Objectif d’épargne : ${name}`,
  },

  whatIf: {
    title: 'Et si', lead: 'Sur la base de vos 12 derniers mois. Rien ici ne change vos données.', changes: 'Qu’est-ce qui changerait ?', result: 'Ce que cela donnerait',
    salary: 'Un autre salaire', salaryNote: 'Saisis le nouveau montant net. Travailler à 80\u00a0% ne donne pas 80\u00a0% du salaire net : les déductions et les impôts changent par paliers. Demande au service du personnel ou utilise un calculateur de salaire net.', now: (amount) => `aujourd’hui ${chf(amount)}`, asToday: (amount) => `Vide compte comme aujourd’hui : ${chf(amount)}`, unreadable: 'Saisis un montant comme 1250.50. D’ici là, cela compte comme aujourd’hui.', newNet: 'Nouveau salaire net par mois', whichSalary: 'Quel salaire ?', whichBill: 'Quelle facture ?', slider: (c) => `Combien de ${c}`,
    bill: 'Une autre facture', billPer: (i) => `Nouveau montant ${PER[i]}`, category: 'Plus ou moins de quelque chose', percent: (n) => (n === 0 ? 'comme aujourd’hui' : `${Math.abs(n)} % de ${n < 0 ? 'moins' : 'plus'}`), about: (amount) => `environ ${chf(amount)} par mois`,
    monthly: 'Quelque chose chaque mois', once: 'Quelque chose une fois', label: 'De quoi s’agit-il ?', cost: 'Coûte', income: 'Rapporte', direction: 'Sens', amount: 'Montant', sofar: 'Un mois typique', inMonth: 'Quel mois ?', add: 'Ajouter un changement', addWhat: 'Quel genre de changement ?', remove: (n) => `Retirer ${n}`, balance: 'Sur vos comptes aujourd’hui', balanceHint: 'Nécessaire seulement pour le solde le plus bas.',
    typical: 'Un mois typique', worst: 'Le mois le plus serré', yearly: 'Toute l’année', lowest: 'Solde le plus bas', today: 'Aujourd’hui', scenario: 'Et si',
    sentence: (before, after) => (before === after ? 'Ajoute un changement pour voir son effet sur un mois typique.' : `Un mois typique vous laisserait ${chf(after)} au lieu de ${chf(before)}.`),
    sentenceHead: 'Un mois typique vous laisse', diff: (d) => (d === 0 ? 'comme aujourd’hui' : `${abs(d)} de ${d > 0 ? 'plus' : 'moins'} qu’aujourd’hui`), chartText: (months) => months.map((m) => `${capital(monthYear(m.month))} : aujourd’hui ${chf(m.before)}, et si ${chf(m.after)}`).join('. ') + '.',
    save: 'Enregistrer ce scénario', saveAs: 'Nom', saved: 'Scénario enregistré.', open: 'Scénarios enregistrés', deleted: 'Scénario supprimé.', untitled: 'Nouveau scénario', update: 'Enregistrer les changements',
    empty: { title: 'Trop tôt pour simuler', body: 'Importe au moins trois mois complets. Vous pourrez ensuite jouer avec ici.' },
  },

  picker: {
    title: 'Choisir une catégorie', search: 'Chercher une catégorie', hint: 'Chercher, par exemple essence', results: 'Catégories qui correspondent', found: (n) => `${n} trouvées`,
    noSpending: 'Pas une dépense', nothing: (typed) => `Il n’y a pas de catégorie pour « ${typed} ».`,
    addLead: 'La créer maintenant ? Tu pourras la modifier plus tard sous Ménage.', addAlso: (typed) => `Aucune ne convient ? Crée « ${typed} » comme catégorie à part.`,
    addFlexible: 'Créer comme flexible', addFixed: 'Créer comme fixe',
    hidden: (name) => `${name} : catégorie masquée.`, showAgain: 'L’afficher de nouveau et la prendre',
    back: 'Retour à toutes les catégories', inGeneral: (name) => `${name}, en général`, everythingIn: (name) => `Tout dans ${name}`,
    addTo: (name) => `Ajouter à ${name}`, addAlsoTo: (typed, name) => `Aucune ne convient ? Ajoute « ${typed} » à ${name}.`,
  },

  categories: {
    title: 'Catégories', lead: (partner) => `Toi et ${partner} utilisez les mêmes, et vous voyez tous les deux leurs noms. Ouvre une catégorie pour la renommer, la masquer ou y ajouter des sous-catégories.`,
    invested: 'Placements', income: 'Revenus', add: 'Ajouter une catégorie', addIt: 'Ajouter', addPart: 'Ajouter une sous-catégorie', newIn: (name) => `Nouveau dans ${name}`,
    about: {
      FLEXIBLE: 'Différent chaque mois, et c’est vous qui décidez.', FIXED: 'Revient tout seul, comme le loyer ou l’assurance.',
      INVESTED: 'Toujours à vous, sous une autre forme : ETF, actions, pilier 3a. Ce n’est pas une dépense.', INCOME: 'L’argent qui entre.',
    },
    name: 'Nom', kind: 'Quel genre de frais ?', save: 'Enregistrer', saved: 'Enregistré.', added: (name) => `${name} : catégorie ajoutée.`,
    partHint: (name) => `Elle compte dans ${name}. Tu la vois en ouvrant ${name}.`,
    hide: 'Masquer', show: 'Afficher de nouveau', hidden: 'Masquée', wasHidden: (name) => `${name} : catégorie masquée.`, shown: (name) => `${name} est de retour.`,
    hideHint: 'Elle n’est plus proposée, et les nouvelles écritures n’y vont plus. Celles qui s’y trouvent restent et comptent toujours.',
    partCount: (n) => count(n, 'sous-catégorie', 'sous-catégories'), someOf: (n, all) => `${n} sur ${all}`, edit: 'Renommer ou masquer', rename: 'Renommer',
    parts: 'Sous-catégories', rest: 'Sans sous-catégorie', count: (n) => `${n} catégories, les mêmes pour vous deux.`,
  },

  sortAgain: {
    line: (n) => `L’app connaît maintenant plus de commerces. ${rows(n)} ${n === 1 ? 'peut' : 'peuvent'} aller à une meilleure place.`,
    look: 'Voir où', title: 'Où elles iraient',
    lead: (n, open) => `${open === 0 ? 'C’est l’app qui les a mises là où elles sont.' : open === n ? `${n === 1 ? 'Elle n’a' : 'Elles n’ont'} pas encore de catégorie.` : `${open} d’entre elles ${open === 1 ? 'n’a' : 'n’ont'} pas encore de catégorie. Les autres, c’est l’app qui les a classées.`} Ce que l’un de vous a choisi reste.`,
    rows, more: (n) => `${n} autres catégories`,
    between: 'Cela change aussi ce qui est compté entre vous.',
    leaves: (names) => `Des écritures quittent ${list(names)}, où vous avez une limite ou un essai en cours.`,
    first: 'Des écritures peuvent aller dans une meilleure catégorie. Classez-les d’abord, ensuite on pourra mesurer.', toReview: 'Aller à Trier',
    sort: 'Les classer', later: 'Pas maintenant', done: 'Les écritures sont classées.',
  },

  learned: {
    count: (n) => (n === 1 ? '1 commerce se classe tout seul.' : `${n} commerces se classent tout seuls.`),
    lead: 'Les nouvelles écritures de ces commerces se classent toutes seules. Touche un commerce pour changer sa catégorie.',
    search: 'Chercher un commerce ou une catégorie',
    none: (typed) => `Il n’y a rien ici pour « ${typed} ».`,
    rows: (n) => (n === 0 ? 'N’a encore rien classé tout seul.' : `A classé ${rows(n)} tout seul.`),
    see: 'Voir ses écritures',
    goes: 'Va dans',
    only: (range) => `Seulement pour les montants : ${range}.`,
    moves: (n) => (n === 0 ? 'Les nouvelles écritures y vont dès maintenant.' : `${n === 1 ? 'L’écriture déjà classée change' : `Les ${n} écritures déjà classées changent`} aussi. Ce que tu as choisi à la main reste.`),
    save: 'Enregistrer',
    saved: (shop, category) => `${shop} va maintenant dans ${category}.`,
    theirs: (partner) => `C’est ${partner} qui l’a décidé, et personne d’autre ne peut le changer.`,
  },

  household: {
    title: 'Ménage', titleFor: (a, b) => `${a} et ${b}`, accounts: 'Comptes', yours: 'à toi', ours: 'à vous deux', through: (d) => (d ? `jusqu’au ${dayYear(d)}` : 'encore rien d’importé'), partnerNote: (partner) => `Les propres comptes ${de(partner)} ne figurent pas ici. Tu vois seulement les écritures que ${partner} partage.`,
    rules: 'Ce que l’app a appris', noAccounts: 'Pas encore de compte. Le premier fichier que tu importes en ouvre un.', noRules: 'Encore rien. Choisis « Toujours » quand tu classes une écriture.', ruleRange: (min, max) => (min !== null && max !== null ? `${chf(min)} à ${chf(max)}` : max !== null ? `jusqu’à ${chf(max)}` : `dès ${chf(min ?? 0)}`), forget: 'Oublier', ruleBy: (partner) => `par ${partner}`, forgotten: 'Oublié. Les écritures déjà classées restent comme elles sont.',
    look: 'Apparence', themes: { system: 'Comme l’appareil', light: 'Clair', dark: 'Sombre' }, privacy: 'Qui voit quoi',
    changePassword: 'Changer le mot de passe', changePasswordBody: 'Partout ailleurs, ta session sera fermée.', currentPassword: 'Mot de passe actuel', newPassword: 'Nouveau mot de passe', savePassword: 'Enregistrer le nouveau mot de passe', passwordChanged: 'Ton mot de passe est changé. Partout ailleurs, ta session est fermée.',
    money: 'Votre argent', onlyYou: 'Seulement pour toi',
    signedInAs: (name) => `Session ouverte : ${name}`,
  },
}
export const t = spaced(written)
