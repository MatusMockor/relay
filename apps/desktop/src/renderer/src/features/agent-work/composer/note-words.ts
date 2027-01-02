import type { WorkNote } from './work-drafts';

export interface NoteWords {
  readonly title: string;
  readonly placeholder: string;
  readonly submit: string;
  readonly cancel: string;
}

export const NOTE_WORDS: Readonly<Record<WorkNote['purpose'], NoteWords>> = {
  return: {
    title: 'Vraciaš úlohu',
    placeholder: 'Čo treba dopracovať?',
    submit: 'Vrátiť',
    cancel: 'Zrušiť vrátenie',
  },
  reject: {
    title: 'Odmietaš návrh',
    placeholder: 'Prečo to odmietaš?',
    submit: 'Odmietnuť návrh',
    cancel: 'Zrušiť odmietnutie',
  },
  answer: {
    title: 'Píšeš vlastnú odpoveď',
    placeholder: 'Tvoja odpoveď',
    submit: 'Odpovedať',
    cancel: 'Zrušiť odpoveď',
  },
};
