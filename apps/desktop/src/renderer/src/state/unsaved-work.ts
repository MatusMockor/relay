import type { DraftContent, RecoveryCopy, RecoveryCopyId } from '@relay/shared';
import type { RecoveryCopies } from '../platform/recovery-copies';

export type UnsavedText = Omit<RecoveryCopy, 'id' | 'savedAt'>;

export interface UnsavedWork {
  readonly id: RecoveryCopyId;
  readonly text: () => UnsavedText | null;
  readonly save: (text: UnsavedText) => Promise<unknown>;
}

interface DueWork {
  readonly work: UnsavedWork;
  readonly text: UnsavedText;
}

const unsaved = new Set<UnsavedWork>();
const editors = new Set<UnsavedWork>();
const attempted = new WeakMap<UnsavedWork, string>();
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

const versionOf = ({ content }: UnsavedText): string => JSON.stringify(content);

const newerThan = (
  works: ReadonlySet<UnsavedWork>,
  known: Pick<WeakMap<UnsavedWork, string>, 'get'>,
): readonly DueWork[] =>
  [...works].flatMap((work) => {
    const text = work.text();
    return text === null || known.get(work) === versionOf(text) ? [] : [{ work, text }];
  });

const isCurrent = ({ work, text }: DueWork): boolean => {
  const current = work.text();
  return current === null || versionOf(current) === versionOf(text);
};

const saveInTurn = ({ work, text }: DueWork): Promise<unknown> => {
  const save = () => (unsaved.has(work) ? work.save(work.text() ?? text) : Promise.resolve(null));
  const turn = (turns.get(work) ?? Promise.resolve()).then(save, save);
  turns.set(work, turn);
  return turn;
};

const hasWords = ({ subject, body }: DraftContent): boolean =>
  subject.trim() !== '' || body.trim() !== '';

const putCopy = async (copies: RecoveryCopies, { work, text }: DueWork): Promise<void> => {
  if (hasWords(text.content)) {
    await copies.put({ ...text, id: work.id, savedAt: new Date().toISOString() });
  }
};

const saveWithCopy = async (copies: RecoveryCopies, due: DueWork): Promise<void> => {
  attempted.set(due.work, versionOf(due.text));
  await putCopy(copies, due).catch(() => undefined);
  await saveInTurn(due);
  if (isCurrent(due)) {
    await copies.remove(due.work.id);
  }
};

export const saveUnsavedWork = async (copies: RecoveryCopies): Promise<void> => {
  let due = newerThan(unsaved, attempted);
  while (due.length > 0) {
    await Promise.allSettled(due.map((item) => saveWithCopy(copies, item)));
    due = newerThan(unsaved, attempted);
  }
};

export const saveEditors = async (): Promise<boolean> => {
  const saved = new Map<UnsavedWork, string>();
  const known = { get: (work: UnsavedWork) => saved.get(work) };
  let due = newerThan(editors, known);
  while (due.length > 0) {
    await Promise.all(
      due.map(async (item) => {
        await saveInTurn(item);
        saved.set(item.work, versionOf(item.text));
      }),
    );
    due = newerThan(editors, known);
  }
  return saved.size > 0;
};
