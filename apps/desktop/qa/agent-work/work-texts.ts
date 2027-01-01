export const TASKS = {
  review: 'Prehľad nástrojov na fakturáciu',
  reply: 'Porovnanie predplatného',
  approve: 'Návrh textu na úvodnú stránku',
  paused: 'Plán skúšobnej prevádzky',
  asking: 'Farby nového rozhrania',
  elsewhere: 'Prístup k testovaciemu serveru',
} as const;

export const ASKED = {
  question: 'Ktorú farbu použiť pre hlavné tlačidlo?',
  choice: 'Modrá',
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
  again: 'Táto správa dorazí až na druhý pokus.',
  hermes: 'Skontroluj, či záloha prebehla.',
  hermesLost: 'Dorazila táto správa do rozhovoru?',
  task: 'Priprav zoznam otázok pre skúšobných zákazníkov.',
  lostTask: 'Navrhni tri názvy pre nový modul.',
  talk: 'Vysvetli mi rozdiel medzi plnou a prírastkovou zálohou.',
  thread: 'Pridaj test na prázdny export faktúr.',
} as const;

export const KEPT = {
  paperclip: 'Rozpísaná správa pre agenta zostáva tu.',
  hermes: 'Rozpísaná otázka pre Hermes zostáva tu.',
  newWork: 'Rozpísané zadanie zostáva v okne.',
} as const;

export const PRIVATE_TEXTS: readonly string[] = [
  ...Object.values(REVIEW).filter((text) => text.length > 24),
  ...Object.values(SENT),
  ...Object.values(KEPT),
];
