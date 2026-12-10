export const SENDING_CARD = 'Odosielam mail...';
export const UNDO_LABEL = 'Späť';
export const OPEN_LABEL = 'Otvoriť';
export const SENT_CARD = 'Mail odoslaný';
export const UNCERTAIN_CARD = 'Mail možno neodišiel';
export const UNKNOWN_TITLE = 'Stav mailu sa nedá overiť';
export const RETRY_LABEL = 'Skúsiť znova';
export const CONFIRMED_TITLE = 'Mail odišiel, ale nepodarilo sa to uložiť';
export const CONFIRMED_RETRY_FAILED = 'Stav mailu sa ani teraz nepodarilo uložiť. Skús to znova.';
export const DISCARD_FAILED = 'Mail sa nepodarilo zahodiť. Skús to znova.';
export const UNSENT_TITLE = 'Neodoslaný mail';
export const UNREADABLE_TITLE = 'Neodoslaný mail sa nepodarilo načítať.';
export const DISCARD_LABEL = 'Zahodiť';
export const PREPARE_FAILED = 'Mail sa nepodarilo pripraviť na odoslanie. Skús to znova.';
export const SAVE_FAILED = 'Mail sa nepodarilo uložiť. Ak zavrieš aplikáciu, zmeny v ňom stratíš.';
export const ACTION_MARK_FAILED = 'Akciu sa nepodarilo uložiť. Skús to znova.';
export const OPEN_FAILED = 'Mail sa nepodarilo otvoriť. Skús to znova.';
export const OPEN_STALE = 'Tento mail sa už nedá otvoriť, jeho stav sa medzitým zmenil.';
export const MISSING_SUBJECT_TITLE = 'Odoslať bez predmetu?';
export const MISSING_SUBJECT_MESSAGE = 'Správa nemá predmet.';
export const MISSING_SUBJECT_BACK = 'Doplniť predmet';
export const MISSING_SUBJECT_SEND = 'Odoslať';
export const SUBJECT_TOO_LONG = 'Predmet je príliš dlhý. Skráť ho na najviac 998 znakov.';
export const RECIPIENT_UNUSABLE = 'Niektorá adresa príjemcu sa nedá použiť. Skontroluj adresy.';
export const SENDER_GONE = 'Účet odosielateľa už nie je v aplikácii.';
export const STALE_COMPOSER =
  'Stav tohto mailu sa medzitým zmenil, preto sa odtiaľto už nedá odoslať. Zruš ho a v prípade potreby napíš nový.';
export const MAYBE_SENT =
  'Tento mail mohol už odísť. Ak ho odošleš znova, príjemca ho môže dostať dvakrát.';
export const FAILURE_CARD_MS = 10_000;

export const failedCard = (reason: string): string => `Odoslanie zlyhalo: ${reason}`;

export const undoAbout = (subject: string): string => `Odoslanie mailu, ${subject}`;

export const resolvedCard = (subject: string): string => `Mail bol odoslaný: ${subject}`;
