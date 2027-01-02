import type { WorkNote } from './work-drafts';

export interface NoteWords {
  readonly title: string;
  readonly placeholder: string;
  readonly submit: string;
  readonly cancel: string;
}

export const NOTE_WORDS: Readonly<Record<WorkNote['purpose'], NoteWords>> = {
  return: {
    title: 'Vraciaš úlohu na dopracovanie',
    placeholder: 'Čo treba dopracovať?',
    submit: 'Vrátiť',
    cancel: 'Nevracať',
  },
  reject: {
    title: 'Odmietaš požiadavku',
    placeholder: 'Prečo to odmietaš?',
    submit: 'Odmietnuť',
    cancel: 'Neodmietať',
  },
  answer: {
    title: 'Odpovedáš na otázku',
    placeholder: 'Tvoja odpoveď',
    submit: 'Odpovedať',
    cancel: 'Neodpovedať',
  },
};
