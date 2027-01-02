export const WAITING = {
  prices: 'Kontrola cenníka služieb',
  letter: 'List pre zákazníkov',
  colors: 'Farby nového rozhrania',
  news: 'Zverejnenie novinky na webe',
  manual: 'Skrátený návod na inštaláciu',
  archive: 'Presun starých podkladov',
  cleaning: 'Čistenie starých záloh',
  backup: 'Kontrola nočnej zálohy',
  version: 'Nová verzia knižnice',
  testing: 'Skúška exportu faktúr',
} as const;

export const IN_ORDER: readonly string[] = Object.values(WAITING);

export const RELAY_SOLVES: readonly string[] = IN_ORDER.slice(0, 8);

export const ASKED = {
  color: 'Ktorú farbu použiť?',
  blue: 'Modrá',
  publish: 'Mám novinku zverejniť?',
  publishAccept: 'Zverejniť hneď',
  publishReject: 'Nechať na neskôr',
  move: 'Mám presunúť staré podklady do archívu?',
  command: 'rm -rf /tmp/stare-zalohy',
  backup: 'Ktorú zálohu skontrolovať?',
  daily: 'Dennú',
} as const;

export const FIRST = {
  expiring: 'Výber hostingu pre ukážku',
  urgent: 'Zaseknutý import kontaktov',
} as const;

export const WORKING = {
  suspicious: 'Migrácia archívu fotografií',
  critical: 'Kontrola odkazov na webe',
  snoozed: 'Zber podkladov k prieskumu',
  healthy: 'Prepis poznámok z porady',
  two: 'Porovnanie dvoch návrhov',
} as const;

export const ENDED = {
  finished: 'Preklad návodu do češtiny',
  cancelled: 'Rozbor cien na trhu',
  interrupted: 'Príprava osnovy školenia',
  idle: 'Otázky k zálohovaniu',
  hermesFailed: 'Zhrnutie dlhej porady',
  t3Cancelled: 'Skúška nového písma',
} as const;

export const FAILED = {
  timedOut: 'Výpočet ročných nákladov',
  reassigned: 'Kontrola starých faktúr',
} as const;

export const OLDER = {
  task: 'Prehľad dodávateľov z jesene',
  code: 'ACM-900',
  document: 'Zmluvné podmienky dodávateľov',
  talk: 'Rozhovor o dodávateľoch papiera',
  query: 'dodávateľ',
  many: 'Archívny záznam',
  manyCount: 130,
} as const;

export const CONTENTS = {
  assignment: 'Priprav cenník troch služieb a označ, čo sa oproti minulému roku zmenilo.',
  lastWords: 'Cenník je pripravený, pri druhej službe navrhujem nižšiu cenu.',
  report: 'Cenník služieb na tento rok',
  reportEnd: 'Posledný riadok cenníka.',
  oldReport: 'Cenník z minulého roka',
  question: 'Zmaž staré zálohy, nechaj len posledné tri.',
} as const;

export const TYPED = {
  unsent: 'Rozpísaná bežná správa zostáva tu.',
  returned: 'Chýba cena pre tretiu službu.',
  rejected: 'Podklady ešte potrebujeme.',
  task: 'Priprav zoznam otázok pre dodávateľov.',
  vanished: 'Zadanie pre agenta, ktorý medzitým zmizol.',
} as const;

export const NOTICED = {
  waiting: 'Návrh pozvánky na stretnutie',
  failed: 'Súhrn mesačných meraní',
  several: ['Prvý návrh plagátu', 'Druhý návrh plagátu', 'Tretí návrh plagátu'],
  opened: 'Zoznam kníh na objednanie',
  outage: 'Úprava kontaktného formulára',
  off: 'Kontrola starých odkazov',
} as const;

export const MORNING = {
  waiting: ['Nočný návrh letáka', 'Nočný návrh rozpočtu', 'Nočný návrh harmonogramu'],
  failed: 'Nočný prepis nahrávky',
  done: ['Nočné triedenie fotografií', 'Nočná kontrola odkazov'],
} as const;

export const PRIVATE_TEXTS: readonly string[] = [
  ...Object.values(TYPED),
  CONTENTS.assignment,
  CONTENTS.lastWords,
  CONTENTS.question,
  ASKED.command,
];
