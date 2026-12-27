import type { Language } from '@rappen/core'

interface Mail { subject: string; text: string }
interface Texts {
  reset: (link: string, minutes: number) => Mail
  newDevice: (device: string, address: string) => Mail
  passwordChanged: () => Mail
  secondStepChanged: () => Mail
  recoveryCode: (left: number) => Mail
  wrongCodes: () => Mail
  newCodes: () => Mail
  partnerJoined: (device: string, address: string) => Mail
  passwordKnown: (device: string, address: string) => Mail
  backupLate: () => Mail
}

// Nothing about money, shops, or the other person: mail travels through many hands.
export const mails: Record<Language, Texts> = {
  en: {
    reset: (link, minutes) => ({ subject: 'Choose a new password', text: `Somebody asked for a new password for your Rappenspalter login.\n\nWas it you? Open this link and choose one. It works once, for ${minutes} minutes:\n${link}\n\nIt was not you? Then do nothing. Your password stays as it is.` }),
    newDevice: (device, address) => ({ subject: 'New login', text: `Somebody logged in to your Rappenspalter with a browser that was not used before: ${device}, from ${address}.\n\nWas it you? Then all is well.\n\nIt was not you? Change your password now. That ends every login.` }),
    passwordChanged: () => ({ subject: 'Your password was changed', text: 'Your Rappenspalter password was changed, and every other login has ended.\n\nIt was not you? Choose “Forgot your password?” on the login page now.' }),
    secondStepChanged: () => ({ subject: 'Your second step was changed', text: 'The second step of your Rappenspalter login was set up or changed.\n\nIt was not you? Change your password now, and tell whoever runs the server.' }),
    recoveryCode: (left) => ({ subject: 'A recovery code was used', text: `Somebody logged in to your Rappenspalter with one of your recovery codes. Codes left: ${left}.\n\nIt was not you? Change your password now, and make new recovery codes.` }),
    wrongCodes: () => ({ subject: 'Somebody knows your password', text: 'Somebody typed your password correctly and then several wrong codes, from a browser that is not known here. They did not get in.\n\nIt was not you? Then somebody knows your password. Change it now.' }),
    newCodes: () => ({ subject: 'New recovery codes', text: 'New recovery codes were made for your Rappenspalter login. The old ones do not work any more.\n\nIt was not you? Change your password now.' }),
    partnerJoined: (device, address) => ({ subject: 'The other person has joined', text: `Somebody has joined your Rappenspalter with the code you made: ${device}, from ${address}.\n\nWas it the person you gave the code to? Then all is well.\n\nIt was somebody else? Then a stranger has that place. Whoever runs the server can empty it: ./server/rappen empty-place.` }),
    passwordKnown: (device, address) => ({ subject: 'Somebody knows your password', text: `Somebody typed your password correctly, but did not finish the login: ${device}, from ${address}. They did not get in.\n\nWas it you? Then all is well.\n\nIt was not you? Then somebody knows your password. Change it now.` }),
    backupLate: () => ({ subject: 'No backup', text: 'The server of your Rappenspalter has made no good backup for more than 26 hours.\n\nWhoever runs it should look: ./server/rappen logs backup. You get the next mail about this only after a good backup in between.' }),
  },
  de: {
    reset: (link, minutes) => ({ subject: 'Neues Passwort wählen', text: `Jemand möchte für dein Login bei Rappenspalter ein neues Passwort.\n\nWarst du das? Öffne diesen Link und wähle eines. Er gilt einmal und ${minutes} Minuten lang:\n${link}\n\nDu warst es nicht? Dann musst du nichts tun. Dein Passwort bleibt, wie es ist.` }),
    newDevice: (device, address) => ({ subject: 'Neues Login', text: `Jemand hat sich bei deinem Rappenspalter mit einem Browser angemeldet, der noch nie benutzt wurde: ${device}, von ${address}.\n\nWarst du das? Dann ist alles gut.\n\nDu warst es nicht? Ändere jetzt dein Passwort. Damit enden alle Logins.` }),
    passwordChanged: () => ({ subject: 'Dein Passwort wurde geändert', text: 'Dein Passwort bei Rappenspalter wurde geändert, und alle anderen Logins sind beendet.\n\nDu warst es nicht? Wähle jetzt auf der Login-Seite «Passwort vergessen?».' }),
    secondStepChanged: () => ({ subject: 'Dein zweiter Schritt wurde geändert', text: 'Der zweite Schritt deines Logins bei Rappenspalter wurde eingerichtet oder geändert.\n\nDu warst es nicht? Ändere jetzt dein Passwort und melde dich bei der Person, die den Server betreibt.' }),
    recoveryCode: (left) => ({ subject: 'Ein Notfallcode wurde benutzt', text: `Jemand hat sich mit einem deiner Notfallcodes bei Rappenspalter angemeldet. Übrige Codes: ${left}.\n\nDu warst es nicht? Ändere jetzt dein Passwort und erstelle neue Notfallcodes.` }),
    wrongCodes: () => ({ subject: 'Jemand kennt vielleicht dein Passwort', text: 'Jemand hat dein Passwort richtig eingegeben und danach mehrere falsche Codes, in einem Browser, der hier nicht bekannt ist. Hineingekommen ist niemand.\n\nDu warst es nicht? Dann kennt jemand dein Passwort. Ändere es jetzt.' }),
    newCodes: () => ({ subject: 'Neue Notfallcodes', text: 'Für dein Login bei Rappenspalter wurden neue Notfallcodes erstellt. Die alten gelten nicht mehr.\n\nDu warst es nicht? Ändere jetzt dein Passwort.' }),
    partnerJoined: (device, address) => ({ subject: 'Die andere Person ist dabei', text: `Jemand ist mit deinem Code deinem Rappenspalter beigetreten: ${device}, von ${address}.\n\nWar es die Person, der du den Code gegeben hast? Dann ist alles gut.\n\nEs war jemand anderes? Dann hat eine fremde Person diesen Platz. Wer den Server betreibt, kann ihn leeren: ./server/rappen empty-place.` }),
    passwordKnown: (device, address) => ({ subject: 'Jemand kennt vielleicht dein Passwort', text: `Jemand hat dein Passwort richtig eingegeben, die Anmeldung aber nicht abgeschlossen: ${device}, von ${address}. Hineingekommen ist niemand.\n\nWarst du das? Dann ist alles gut.\n\nDu warst es nicht? Dann kennt jemand dein Passwort. Ändere es jetzt.` }),
    backupLate: () => ({ subject: 'Kein Backup', text: 'Der Server deines Rappenspalters hat seit mehr als 26 Stunden kein gutes Backup gemacht.\n\nWer ihn betreibt, sollte nachsehen: ./server/rappen logs backup. Das nächste Mail dazu kommt erst, wenn es dazwischen ein gutes Backup gab.' }),
  },
  it: {
    reset: (link, minutes) => ({ subject: 'Scegli una nuova password', text: `Qualcuno ha chiesto una nuova password per il tuo accesso a Rappenspalter.\n\nEri tu? Apri questo link e scegline una. Funziona una volta sola, per ${minutes} minuti:\n${link}\n\nNon eri tu? Non devi fare nulla. La tua password resta com’è.` }),
    newDevice: (device, address) => ({ subject: 'Nuovo accesso', text: `Qualcuno è entrato nel tuo Rappenspalter con un browser mai usato prima: ${device}, da ${address}.\n\nEri tu? Allora va tutto bene.\n\nNon eri tu? Cambia subito la password. Così terminano tutti gli accessi.` }),
    passwordChanged: () => ({ subject: 'La tua password è stata cambiata', text: 'La tua password di Rappenspalter è stata cambiata e tutti gli altri accessi sono terminati.\n\nNon eri tu? Scegli subito «Password dimenticata?» nella pagina di accesso.' }),
    secondStepChanged: () => ({ subject: 'Il tuo secondo passaggio è stato cambiato', text: 'Il secondo passaggio del tuo accesso a Rappenspalter è stato impostato o cambiato.\n\nNon eri tu? Cambia subito la password e avvisa chi gestisce il server.' }),
    recoveryCode: (left) => ({ subject: 'È stato usato un codice di emergenza', text: `Qualcuno è entrato nel tuo Rappenspalter con uno dei tuoi codici di emergenza. Codici rimasti: ${left}.\n\nNon eri tu? Cambia subito la password e crea nuovi codici.` }),
    wrongCodes: () => ({ subject: 'Forse qualcuno conosce la tua password', text: 'Qualcuno ha inserito la tua password giusta e poi diversi codici sbagliati, con un browser che qui non è conosciuto. Non è entrato.\n\nNon eri tu? Allora qualcuno conosce la tua password. Cambiala subito.' }),
    newCodes: () => ({ subject: 'Nuovi codici di emergenza', text: 'Per il tuo accesso a Rappenspalter sono stati creati nuovi codici di emergenza. Quelli vecchi non valgono più.\n\nNon eri tu? Cambia subito la password.' }),
    partnerJoined: (device, address) => ({ subject: 'L’altra persona è entrata', text: `Qualcuno è entrato nel tuo Rappenspalter con il codice che hai creato: ${device}, da ${address}.\n\nEra la persona a cui hai dato il codice? Allora va tutto bene.\n\nEra qualcun altro? Allora quel posto è occupato da una persona estranea. Chi gestisce il server può liberarlo: ./server/rappen empty-place.` }),
    passwordKnown: (device, address) => ({ subject: 'Forse qualcuno conosce la tua password', text: `Qualcuno ha inserito la tua password giusta, ma non ha completato l’accesso: ${device}, da ${address}. Non è entrato.\n\nEri tu? Allora va tutto bene.\n\nNon eri tu? Allora qualcuno conosce la tua password. Cambiala subito.` }),
    backupLate: () => ({ subject: 'Nessun backup', text: 'Il server del tuo Rappenspalter non fa un backup riuscito da più di 26 ore.\n\nChi lo gestisce dovrebbe controllare: ./server/rappen logs backup. La prossima e-mail su questo arriva solo dopo un backup riuscito.' }),
  },
  es: {
    reset: (link, minutes) => ({ subject: 'Elige una contraseña nueva', text: `Alguien ha pedido una contraseña nueva para tu acceso a Rappenspalter.\n\n¿Has sido tú? Abre este enlace y elige una. Funciona una sola vez, durante ${minutes} minutos:\n${link}\n\n¿No has sido tú? No hagas nada. Tu contraseña sigue igual.` }),
    newDevice: (device, address) => ({ subject: 'Nuevo acceso', text: `Alguien ha entrado en tu Rappenspalter con un navegador que no se había usado antes: ${device}, desde ${address}.\n\n¿Has sido tú? Entonces todo está bien.\n\n¿No has sido tú? Cambia ahora tu contraseña. Así terminan todos los accesos.` }),
    passwordChanged: () => ({ subject: 'Tu contraseña ha cambiado', text: 'La contraseña de tu Rappenspalter ha cambiado y todos los demás accesos han terminado.\n\n¿No has sido tú? Elige ahora «¿Has olvidado tu contraseña?» en la página de acceso.' }),
    secondStepChanged: () => ({ subject: 'Tu segundo paso ha cambiado', text: 'El segundo paso de tu acceso a Rappenspalter se ha configurado o cambiado.\n\n¿No has sido tú? Cambia ahora tu contraseña y avisa a quien lleva el servidor.' }),
    recoveryCode: (left) => ({ subject: 'Se ha usado un código de emergencia', text: `Alguien ha entrado en tu Rappenspalter con uno de tus códigos de emergencia. Códigos que quedan: ${left}.\n\n¿No has sido tú? Cambia ahora tu contraseña y crea códigos nuevos.` }),
    wrongCodes: () => ({ subject: 'Puede que alguien sepa tu contraseña', text: 'Alguien ha escrito bien tu contraseña y después varios códigos equivocados, con un navegador que aquí no se conoce. No ha entrado.\n\n¿No has sido tú? Entonces alguien sabe tu contraseña. Cámbiala ahora.' }),
    newCodes: () => ({ subject: 'Códigos de emergencia nuevos', text: 'Se han creado códigos de emergencia nuevos para tu acceso a Rappenspalter. Los antiguos ya no valen.\n\n¿No has sido tú? Cambia ahora tu contraseña.' }),
    partnerJoined: (device, address) => ({ subject: 'La otra persona ya está dentro', text: `Alguien ha entrado en tu Rappenspalter con el código que creaste: ${device}, desde ${address}.\n\n¿Era la persona a la que diste el código? Entonces todo está bien.\n\n¿Era otra persona? Entonces alguien ajeno ocupa ese lugar. Quien lleva el servidor puede vaciarlo: ./server/rappen empty-place.` }),
    passwordKnown: (device, address) => ({ subject: 'Puede que alguien sepa tu contraseña', text: `Alguien ha escrito bien tu contraseña, pero no ha terminado de entrar: ${device}, desde ${address}. No ha entrado.\n\n¿Has sido tú? Entonces todo está bien.\n\n¿No has sido tú? Entonces alguien sabe tu contraseña. Cámbiala ahora.` }),
    backupLate: () => ({ subject: 'No hay copia de seguridad', text: 'El servidor de tu Rappenspalter lleva más de 26 horas sin hacer una copia de seguridad correcta.\n\nQuien lo lleva debería mirarlo: ./server/rappen logs backup. El próximo correo sobre esto solo llega después de una copia correcta.' }),
  },
  fr: {
    reset: (link, minutes) => ({ subject: 'Choisis un nouveau mot de passe', text: `Quelqu’un a demandé un nouveau mot de passe pour ton accès à Rappenspalter.\n\nC’était toi ? Ouvre ce lien et choisis-en un. Il fonctionne une seule fois, pendant ${minutes} minutes :\n${link}\n\nCe n’était pas toi ? Ne fais rien. Ton mot de passe reste le même.` }),
    newDevice: (device, address) => ({ subject: 'Nouvelle connexion', text: `Quelqu’un s’est connecté à ton Rappenspalter avec un navigateur jamais utilisé auparavant : ${device}, depuis ${address}.\n\nC’était toi ? Alors tout va bien.\n\nCe n’était pas toi ? Change ton mot de passe maintenant. Cela met fin à toutes les connexions.` }),
    passwordChanged: () => ({ subject: 'Ton mot de passe a été changé', text: 'Ton mot de passe Rappenspalter a été changé et toutes les autres connexions ont pris fin.\n\nCe n’était pas toi ? Choisis maintenant « Mot de passe oublié ? » sur la page de connexion.' }),
    secondStepChanged: () => ({ subject: 'Ta deuxième étape a été changée', text: 'La deuxième étape de ta connexion à Rappenspalter a été configurée ou changée.\n\nCe n’était pas toi ? Change ton mot de passe maintenant et préviens la personne qui gère le serveur.' }),
    recoveryCode: (left) => ({ subject: 'Un code de secours a été utilisé', text: `Quelqu’un s’est connecté à ton Rappenspalter avec un de tes codes de secours. Codes restants : ${left}.\n\nCe n’était pas toi ? Change ton mot de passe maintenant et crée de nouveaux codes.` }),
    wrongCodes: () => ({ subject: 'Quelqu’un connaît peut-être ton mot de passe', text: 'Quelqu’un a saisi correctement ton mot de passe, puis plusieurs codes faux, avec un navigateur inconnu ici. Personne n’est entré.\n\nCe n’était pas toi ? Alors quelqu’un connaît ton mot de passe. Change-le maintenant.' }),
    newCodes: () => ({ subject: 'Nouveaux codes de secours', text: 'De nouveaux codes de secours ont été créés pour ton accès à Rappenspalter. Les anciens ne sont plus valables.\n\nCe n’était pas toi ? Change ton mot de passe maintenant.' }),
    partnerJoined: (device, address) => ({ subject: 'L’autre personne est là', text: `Quelqu’un a rejoint ton Rappenspalter avec le code que tu as créé : ${device}, depuis ${address}.\n\nC’était la personne à qui tu as donné le code ? Alors tout va bien.\n\nC’était quelqu’un d’autre ? Alors une personne inconnue occupe cette place. La personne qui gère le serveur peut la libérer : ./server/rappen empty-place.` }),
    passwordKnown: (device, address) => ({ subject: 'Quelqu’un connaît peut-être ton mot de passe', text: `Quelqu’un a saisi correctement ton mot de passe, mais n’a pas terminé la connexion : ${device}, depuis ${address}. Personne n’est entré.\n\nC’était toi ? Alors tout va bien.\n\nCe n’était pas toi ? Alors quelqu’un connaît ton mot de passe. Change-le maintenant.` }),
    backupLate: () => ({ subject: 'Pas de sauvegarde', text: 'Le serveur de ton Rappenspalter n’a pas fait de sauvegarde réussie depuis plus de 26 heures.\n\nLa personne qui le gère devrait regarder : ./server/rappen logs backup. Le prochain e-mail à ce sujet n’arrive qu’après une sauvegarde réussie.' }),
  },
}
export type MailKind = keyof Texts
