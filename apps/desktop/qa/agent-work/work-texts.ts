export const TASKS = {
  review: 'Prehľad nástrojov na fakturáciu',
  reply: 'Porovnanie predplatného',
  approve: 'Návrh textu na úvodnú stránku',
  paused: 'Plán skúšobnej prevádzky',
  asking: 'Farby nového rozhrania',
  elsewhere: 'Prístup k testovaciemu serveru',
  confirm: 'Zverejnenie novej cenníkovej stránky',
  stopped: 'Dlhý rozbor konkurencie',
  closed: 'Preklad pomocníka',
  withdrawn: 'Návrh uvítacieho e-mailu',
} as const;

export const ASKED = {
  question: 'Ktorú farbu použiť pre hlavné tlačidlo?',
  choice: 'Modrá',
  confirm: 'Mám stránku zverejniť?',
  elsewhere: 'Povoľ agentovi prístup k serveru',
} as const;

export const REVIEW = {
  assignment: 'Porovnaj tri nástroje na fakturáciu pre malú firmu.',
  comment: 'Porovnanie je hotové, odporúčam druhý nástroj.',
  raw: 'Surové značky sa nevykreslia.',
  document: 'Porovnanie nástrojov',
  deep: 'Záver porovnania je až na konci dokumentu.',
  linked: 'ACM-3',
} as const;

export const TALKS = {
  running: 'Ranný prehľad správ',
  live: 'Úprava zálohovania',
  long: 'Príprava veľkého vydania',
  firstOfLong: 'Prvá správa dlhého rozhovoru',
  lastOfLong: 'Posledná odpoveď dlhého rozhovoru',
} as const;

export const SENT = {
  reply: 'Doplň, prosím, aj cenu za rok.',
  held: 'Táto správa odíde iba raz.',
  file: 'Posielam podklady v prílohe.',
  returned: 'Chýba porovnanie podpory v slovenčine.',
  unsure: 'Táto odpoveď sa cestou stratí.',
  noProof: 'Táto správa dorazila, ale zdroj to nevie potvrdiť.',
  reopened: 'Ešte doplň slovníček pojmov.',
  again: 'Táto správa dorazí až na druhý pokus.',
  hermes: 'Skontroluj, či záloha prebehla.',
  hermesLost: 'Dorazila táto správa do rozhovoru?',
  task: 'Priprav zoznam otázok pre skúšobných zákazníkov.',
  lostTask: 'Navrhni tri názvy pre nový modul.',
  keptTask: 'Priprav osnovu školenia pre nových kolegov.',
  talk: 'Vysvetli mi rozdiel medzi plnou a prírastkovou zálohou.',
  thread: 'Pridaj test na prázdny export faktúr.',
  lostFile: 'Podklady k cenám sú v prílohe.',
  otherSetup: 'Táto správa patrí pôvodnému nastaveniu zdroja.',
  expiredTask: 'Priprav zoznam dodávateľov na budúci rok.',
} as const;

export const SAID = {
  running: 'Ranný prehľad začína poštou.',
  begun: 'Začiatok odpovede.',
  missed: 'Táto časť prišla počas výpadku.',
  after: 'Táto časť prišla po obnovení.',
  elsewhere: 'Otázka položená priamo v Hermese.',
  signedIn: 'Táto odpoveď prišla po novom prihlásení.',
} as const;

export const KEPT = {
  paperclip: 'Rozpísaná správa pre agenta zostáva tu.',
  hermes: 'Rozpísaná otázka pre Hermes zostáva tu.',
  newWork: 'Rozpísané zadanie zostáva v okne.',
} as const;

export const PRIVATE_TEXTS: readonly string[] = [
  ...Object.values(REVIEW).filter((text) => text.length > 24),
  ...Object.values(SENT),
  ...Object.values(SAID),
  ...Object.values(KEPT),
];
