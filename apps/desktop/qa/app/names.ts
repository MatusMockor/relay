export const SOURCES = {
  slack: 'Slack',
  discord: 'Discord',
  t3: 'T3 Code',
  hermes: 'Hermes',
  paperclip: 'Paperclip',
  mail: 'Pošta',
} as const;

export type SourceName = (typeof SOURCES)[keyof typeof SOURCES];

export const ALL_SOURCES: readonly SourceName[] = Object.values(SOURCES);

export const SIDEBAR = {
  region: 'Priečinky',
  next: 'Na rade',
  allAgents: 'Všetci agenti',
  inbox: 'Doručená pošta',
  manage: 'Spravovať zdroje',
} as const;

export const NEXT = {
  title: 'Na rade',
  everything: 'Všetko',
  toSolve: /^Na riešenie/,
  sections: {
    chat: 'Zmienky a priame správy',
    attention: 'Agenti vyžadujú pozornosť',
    finished: 'Dokončené',
    mail: 'Dôležitá pošta',
  },
  preview: 'Náhľad',
  openThread: /^Otvoriť (?:vlákno|konverzáciu)$/,
  states: { waiting: 'Čaká', failed: 'Zlyhalo', finished: 'Hotovo' },
} as const;

export const SOURCES_PAGE = {
  title: 'Čo chceš sledovať v Relay?',
  connect: 'Pripojiť',
  hide: 'Skryť',
  show: 'Zobraziť',
  connected: 'Pripojené',
  showHidden: 'Zobraziť skryté zdroje',
} as const;

export const AGENTS = {
  title: 'Prehľad agentov',
  detail: 'Detail úlohy',
  sections: ['Čaká na teba', 'Zlyhalo', 'Pracuje', 'Dokončené'],
  openIn: (source: string) => `Otvoriť v ${source}`,
} as const;

export const HAND_OVER = 'Odovzdať agentovi';

export const LAUNCHER = {
  title: /^(?:Skontrolovať v kóde|Odovzdať agentovi)$/,
  signIn: 'Prihlásiť sa',
  project: 'Projekt',
  start: /^Spustiť(?: v T3 Code)?$/,
  cancel: 'Zrušiť',
} as const;

export const UNIFIED = 'Všetky správy';
