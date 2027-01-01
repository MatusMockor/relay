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
  region: /^(?:Zdroje|Priečinky)$/,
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
    threads: 'Odpovede vo vláknach',
    finished: 'Dokončené',
    mail: 'Dôležitá pošta',
  },
  openThread: /^Otvoriť (?:vlákno|konverzáciu)$/,
} as const;

export const SOURCES_PAGE = {
  title: 'Čo chceš sledovať v Relay?',
  connect: 'Pripojiť',
  hide: 'Skryť',
  show: 'Zobraziť',
  connected: 'Pripojené',
  showHidden: 'Zobraziť skryté zdroje',
} as const;

export const RIGHT_PANEL = 'Pravý panel';

export const AGENTS = {
  sections: ['Čaká na teba', 'Zlyhalo', 'Pracuje', 'Dokončené'],
  openIn: (source: string) => `Otvoriť v ${source}`,
  open: 'Otvoriť',
  newWork: 'Nová práca',
} as const;

export const HAND_OVER = 'Odovzdať agentovi';

export const LAUNCHER = {
  title: 'Odovzdať agentovi',
  signIn: 'Prihlásenie do T3 Code',
  change: 'Zmeniť',
  project: 'Projekt',
  start: 'Spustiť',
  cancel: 'Zrušiť',
} as const;

export const UNIFIED = 'Všetky správy';
