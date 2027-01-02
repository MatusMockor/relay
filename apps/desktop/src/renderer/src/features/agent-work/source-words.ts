import type { AgentWorkSourceKind } from '@relay/shared';

interface SourceWords {
  readonly solveThere: string;
  readonly openThere: string;
  readonly work: string;
  readonly back: string;
  readonly others: string;
}

export const SOURCE_WORDS: Readonly<Record<AgentWorkSourceKind, SourceWords>> = {
  hermes: {
    solveThere: 'Toto vyrieš v Hermese.',
    openThere: 'Otvoriť v Hermese',
    work: 'Rozhovor',
    back: 'Späť na rozhovor',
    others: 'Ďalšie rozhovory',
  },
  paperclip: {
    solveThere: 'Toto vyrieš v Paperclipe.',
    openThere: 'Otvoriť v Paperclipe',
    work: 'Úloha',
    back: 'Späť na úlohu',
    others: 'Ďalšie úlohy',
  },
};
