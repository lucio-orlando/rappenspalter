import type { Language } from '@rappen/core'

interface Mail { subject: string; text: string }
interface Texts {
  reset: (link: string, minutes: number) => Mail
  newDevice: (device: string, address: string) => Mail
  passwordChanged: () => Mail
  secondStepChanged: () => Mail
  recoveryCode: (left: number) => Mail
}

// Nothing about money, shops, or the other person: mail travels through many hands.
export const mails: Record<Language, Texts> = {
  en: {
    reset: (link, minutes) => ({ subject: 'Choose a new password', text: `Somebody asked for a new password for your Rappenspalter login.\n\nWas it you? Open this link and choose one. It works once, for ${minutes} minutes:\n${link}\n\nIt was not you? Then do nothing. Your password stays as it is.` }),
    newDevice: (device, address) => ({ subject: 'New login', text: `Somebody logged in to your Rappenspalter with a browser that was not used before: ${device}, from ${address}.\n\nWas it you? Then all is well.\n\nIt was not you? Change your password now. That ends every login.` }),
    passwordChanged: () => ({ subject: 'Your password was changed', text: 'Your Rappenspalter password was changed, and every other login has ended.\n\nIt was not you? Choose “Forgot your password?” on the login page now.' }),
    secondStepChanged: () => ({ subject: 'Your second step was changed', text: 'The second step of your Rappenspalter login was set up or changed.\n\nIt was not you? Change your password now, and tell whoever runs the server.' }),
    recoveryCode: (left) => ({ subject: 'A recovery code was used', text: `Somebody logged in to your Rappenspalter with one of your recovery codes. Codes left: ${left}.\n\nIt was not you? Change your password now, and make new recovery codes.` }),
  },
  de: {
    reset: (link, minutes) => ({ subject: 'Neues Passwort wählen', text: `Jemand möchte für dein Login bei Rappenspalter ein neues Passwort.\n\nWarst du das? Öffne diesen Link und wähle eines. Er gilt einmal und ${minutes} Minuten lang:\n${link}\n\nDu warst es nicht? Dann musst du nichts tun. Dein Passwort bleibt, wie es ist.` }),
    newDevice: (device, address) => ({ subject: 'Neues Login', text: `Jemand hat sich bei deinem Rappenspalter mit einem Browser angemeldet, der noch nie benutzt wurde: ${device}, von ${address}.\n\nWarst du das? Dann ist alles gut.\n\nDu warst es nicht? Ändere jetzt dein Passwort. Damit enden alle Logins.` }),
    passwordChanged: () => ({ subject: 'Dein Passwort wurde geändert', text: 'Dein Passwort bei Rappenspalter wurde geändert, und alle anderen Logins sind beendet.\n\nDu warst es nicht? Wähle jetzt auf der Login-Seite «Passwort vergessen?».' }),
    secondStepChanged: () => ({ subject: 'Dein zweiter Schritt wurde geändert', text: 'Der zweite Schritt deines Logins bei Rappenspalter wurde eingerichtet oder geändert.\n\nDu warst es nicht? Ändere jetzt dein Passwort und melde dich bei der Person, die den Server betreibt.' }),
    recoveryCode: (left) => ({ subject: 'Ein Notfallcode wurde benutzt', text: `Jemand hat sich mit einem deiner Notfallcodes bei Rappenspalter angemeldet. Übrige Codes: ${left}.\n\nDu warst es nicht? Ändere jetzt dein Passwort und erstelle neue Notfallcodes.` }),
  },
  it: {
    reset: (link, minutes) => ({ subject: 'Scegli una nuova password', text: `Qualcuno ha chiesto una nuova password per il tuo accesso a Rappenspalter.\n\nEri tu? Apri questo link e scegline una. Funziona una volta sola, per ${minutes} minuti:\n${link}\n\nNon eri tu? Non devi fare nulla. La tua password resta com’è.` }),
    newDevice: (device, address) => ({ subject: 'Nuovo accesso', text: `Qualcuno è entrato nel tuo Rappenspalter con un browser mai usato prima: ${device}, da ${address}.\n\nEri tu? Allora va tutto bene.\n\nNon eri tu? Cambia subito la password. Così terminano tutti gli accessi.` }),
    passwordChanged: () => ({ subject: 'La tua password è stata cambiata', text: 'La tua password di Rappenspalter è stata cambiata e tutti gli altri accessi sono terminati.\n\nNon eri tu? Scegli subito «Password dimenticata?» nella pagina di accesso.' }),
    secondStepChanged: () => ({ subject: 'Il tuo secondo passaggio è stato cambiato', text: 'Il secondo passaggio del tuo accesso a Rappenspalter è stato impostato o cambiato.\n\nNon eri tu? Cambia subito la password e avvisa chi gestisce il server.' }),
    recoveryCode: (left) => ({ subject: 'È stato usato un codice di emergenza', text: `Qualcuno è entrato nel tuo Rappenspalter con uno dei tuoi codici di emergenza. Codici rimasti: ${left}.\n\nNon eri tu? Cambia subito la password e crea nuovi codici.` }),
  },
  es: {
    reset: (link, minutes) => ({ subject: 'Elige una contraseña nueva', text: `Alguien ha pedido una contraseña nueva para tu acceso a Rappenspalter.\n\n¿Has sido tú? Abre este enlace y elige una. Funciona una sola vez, durante ${minutes} minutos:\n${link}\n\n¿No has sido tú? No hagas nada. Tu contraseña sigue igual.` }),
    newDevice: (device, address) => ({ subject: 'Nuevo acceso', text: `Alguien ha entrado en tu Rappenspalter con un navegador que no se había usado antes: ${device}, desde ${address}.\n\n¿Has sido tú? Entonces todo está bien.\n\n¿No has sido tú? Cambia ahora tu contraseña. Así terminan todos los accesos.` }),
    passwordChanged: () => ({ subject: 'Tu contraseña ha cambiado', text: 'La contraseña de tu Rappenspalter ha cambiado y todos los demás accesos han terminado.\n\n¿No has sido tú? Elige ahora «¿Has olvidado tu contraseña?» en la página de acceso.' }),
    secondStepChanged: () => ({ subject: 'Tu segundo paso ha cambiado', text: 'El segundo paso de tu acceso a Rappenspalter se ha configurado o cambiado.\n\n¿No has sido tú? Cambia ahora tu contraseña y avisa a quien lleva el servidor.' }),
    recoveryCode: (left) => ({ subject: 'Se ha usado un código de emergencia', text: `Alguien ha entrado en tu Rappenspalter con uno de tus códigos de emergencia. Códigos que quedan: ${left}.\n\n¿No has sido tú? Cambia ahora tu contraseña y crea códigos nuevos.` }),
  },
  fr: {
    reset: (link, minutes) => ({ subject: 'Choisis un nouveau mot de passe', text: `Quelqu’un a demandé un nouveau mot de passe pour ton accès à Rappenspalter.\n\nC’était toi ? Ouvre ce lien et choisis-en un. Il fonctionne une seule fois, pendant ${minutes} minutes :\n${link}\n\nCe n’était pas toi ? Ne fais rien. Ton mot de passe reste le même.` }),
    newDevice: (device, address) => ({ subject: 'Nouvelle connexion', text: `Quelqu’un s’est connecté à ton Rappenspalter avec un navigateur jamais utilisé auparavant : ${device}, depuis ${address}.\n\nC’était toi ? Alors tout va bien.\n\nCe n’était pas toi ? Change ton mot de passe maintenant. Cela met fin à toutes les connexions.` }),
    passwordChanged: () => ({ subject: 'Ton mot de passe a été changé', text: 'Ton mot de passe Rappenspalter a été changé et toutes les autres connexions ont pris fin.\n\nCe n’était pas toi ? Choisis maintenant « Mot de passe oublié ? » sur la page de connexion.' }),
    secondStepChanged: () => ({ subject: 'Ta deuxième étape a été changée', text: 'La deuxième étape de ta connexion à Rappenspalter a été configurée ou changée.\n\nCe n’était pas toi ? Change ton mot de passe maintenant et préviens la personne qui gère le serveur.' }),
    recoveryCode: (left) => ({ subject: 'Un code de secours a été utilisé', text: `Quelqu’un s’est connecté à ton Rappenspalter avec un de tes codes de secours. Codes restants : ${left}.\n\nCe n’était pas toi ? Change ton mot de passe maintenant et crée de nouveaux codes.` }),
  },
}
export type MailKind = keyof Texts
