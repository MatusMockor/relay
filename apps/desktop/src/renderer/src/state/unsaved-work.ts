import type { RecoveryCopyId } from '@relay/shared';
import { type UnsavedText, versionOf } from './unsaved-text';

export interface UnsavedWork {
  readonly id: RecoveryCopyId;
  readonly text: () => UnsavedText | null;
  readonly save: (text: UnsavedText) => Promise<unknown>;
  readonly draftId: () => string | null;
  readonly copyable?: () => boolean;
}

export interface DueWork {
  readonly work: UnsavedWork;
  readonly text: UnsavedText;
}

export type Versions = Map<UnsavedWork, string>;

const unsaved = new Set<UnsavedWork>();
const editors = new Set<UnsavedWork>();
const turns = new WeakMap<UnsavedWork, Promise<unknown>>();

export const holdUnsavedWork = (work: UnsavedWork): (() => void) => {
  unsaved.add(work);
  return () => {
    unsaved.delete(work);
  };
};

export const holdEditor = (work: UnsavedWork): (() => void) => {
  const release = holdUnsavedWork(work);
  editors.add(work);
  return () => {
    release();
    editors.delete(work);
  };
};

export const forgetUnsavedWork = (): void => {
  unsaved.clear();
  editors.clear();
};

export const isInEditor = (draftId: string): boolean =>
  [...editors].some((editor) => editor.draftId() === draftId);

export const isLeavingEditor = (draftId: string): boolean =>
  [...unsaved].some((work) => !editors.has(work) && work.draftId() === draftId);

const newerThan = (works: ReadonlySet<UnsavedWork>, known: Versions): readonly DueWork[] =>
  [...works].flatMap((work) => {
    const text = work.text();
    return text === null || known.get(work) === versionOf(text) ? [] : [{ work, text }];
  });

export const unsavedSince = (known: Versions): readonly DueWork[] => newerThan(unsaved, known);

export const isCurrent = ({ work, text }: DueWork): boolean => {
  const current = work.text();
  return current === null || versionOf(current) === versionOf(text);
};

export const saveInTurn = ({ work }: DueWork): Promise<unknown> => {
  const save = () => {
    const text = unsaved.has(work) ? work.text() : null;
    return text === null ? Promise.resolve(null) : work.save(text);
  };
  const turn = (turns.get(work) ?? Promise.resolve()).then(save, save);
  turns.set(work, turn);
  return turn;
};

export const saveEditors = async (): Promise<boolean> => {
  const saved: Versions = new Map();
  let due = newerThan(editors, saved);
  while (due.length > 0) {
    await Promise.all(
      due.map(async (item) => {
        await saveInTurn(item);
        saved.set(item.work, versionOf(item.text));
      }),
    );
    due = newerThan(editors, saved);
  }
  return saved.size > 0;
};
