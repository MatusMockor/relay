import type { AgentWorkSourceKind } from '@relay/shared';

export const REPLACED = {
  choose: (name: string): string =>
    `${name} je v Relay odvtedy nastavený inak. Vyber znova, komu má zadanie ísť.`,
  sent: (name: string): string =>
    `Zadanie išlo ešte do predošlého nastavenia zdroja ${name}. Tu sa už nedá skontrolovať ani poslať znova. Pozri sa naň priamo tam, alebo v Relay vráť pôvodné nastavenie.`,
} as const;

export const GONE: Readonly<Record<AgentWorkSourceKind, string>> = {
  hermes: 'Profil, ktorému malo zadanie ísť, už v Hermese nie je. Vyber znova, komu má ísť.',
  paperclip:
    'Firma alebo agent, ktorému malo zadanie ísť, už v Paperclipe nie je. Vyber znova, komu má ísť.',
};

export const EXPIRED =
  'Od odoslania prešlo viac ako 6 dní. Relay už nevie zistiť, či úloha vznikla, a opakované odoslanie by mohlo vytvoriť druhú. Pozri sa do prehľadu. Úlohy hotové viac ako dva dni v ňom už nie sú, tie nájdeš len priamo v Paperclipe. Potom zadanie zahoď, alebo ho zadaj ako novú úlohu.';

export const filesToReturn = (names: readonly string[]): string =>
  names.length === 0 ? '' : ` Do nového zadania treba znova priložiť súbory: ${names.join(', ')}.`;

export interface WorkCopy {
  readonly placeholder: string;
  readonly note: string;
  readonly start: string;
  readonly started: string;
  readonly failed: string;
  readonly uncertain: string;
  readonly nothingFound: string;
  readonly loading: string;
}

export const PAUSED_NOTE =
  'V Paperclipe vznikne úloha, ale agent je pozastavený. Pustí sa do nej, až keď ho spustíš.';

export const WORK_COPY: Readonly<Record<AgentWorkSourceKind, WorkCopy>> = {
  hermes: {
    placeholder: 'Napíš, čo má Hermes spraviť.',
    note: 'V Hermese vznikne nový rozhovor a otvorí sa v Relay. Odpoveď uvidíš priamo v ňom.',
    start: 'Začať rozhovor',
    started: 'Rozhovor v Hermese sa začal.',
    failed: 'Rozhovor nevznikol.',
    uncertain: 'Hermes nepotvrdil, či rozhovor vznikol.',
    nothingFound: 'V Hermese zatiaľ nie je žiadny nový rozhovor.',
    loading: 'Načítavam profily z Hermesu…',
  },
  paperclip: {
    placeholder: 'Opíš úlohu pre agenta.',
    note: 'V Paperclipe vznikne úloha a agent sa do nej hneď pustí. Odpoveď uvidíš v Relay v časti Na rade.',
    start: 'Zadať úlohu',
    started: 'Úloha v Paperclipe vznikla.',
    failed: 'Úloha nevznikla.',
    uncertain: 'Paperclip nepotvrdil, či úloha vznikla.',
    nothingFound: 'V Paperclipe zatiaľ nie je žiadna nová úloha.',
    loading: 'Načítavam firmy a agentov z Paperclipu…',
  },
};
