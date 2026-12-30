import type { LauncherAddedProject, LauncherAddProjectFailure } from '@relay/shared';

export const ADDED_TEXTS: Readonly<
  Record<Exclude<LauncherAddedProject['status'], 'failed'>, string>
> = {
  added: 'Projekt je pridaný a vybraný.',
  existing: 'Tento priečinok už projekt má, je vybraný.',
};

export const ADD_PROJECT_FAILURES: Readonly<Record<LauncherAddProjectFailure, string>> = {
  'sign-in-required':
    'Projekt sa nepridal. Relay nie je prihlásený do T3 Code alebo prihlásenie vypršalo.',
  'access-denied': 'Projekt sa nepridal, prihlásenie na to nemá prístup. Pridaj ho v T3 Code.',
  'machine-offline': 'Projekt sa nepridal, vybraný stroj je offline.',
  'machine-expired':
    'Projekt sa nepridal, prepojenie s vybraným strojom vypršalo. Obnov ho v T3 Code.',
  'invalid-path': 'Toto nie je platná cesta. Zadaj celú cestu od koreňa disku, bez skratky ~.',
  'folder-missing': 'Taký priečinok na vybranom stroji nie je. Skontroluj cestu.',
  'project-hidden':
    'Tento priečinok už v T3 Code projekt má, ale v zozname nie je, napríklad je archivovaný.',
  refused: 'T3 Code tento priečinok ako projekt neprijal.',
  uncertain:
    'T3 Code neodpovedal, projekt možno vznikol. Ďalší pokus najprv skontroluje zoznam projektov.',
  unavailable: 'T3 Code teraz neodpovedá, projekt sa nepridal. Skús to znova o chvíľu.',
};
