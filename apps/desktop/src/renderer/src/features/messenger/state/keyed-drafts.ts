import { z } from 'zod';
import { create } from 'zustand';
import { readStored, writeStored } from '../../emoji/stored-value';

export type Keyed<Value> = Readonly<Record<string, Value>>;

export interface DraftStorage<Draft> {
  read(): Keyed<Draft>;
  write(drafts: Keyed<Draft>): void;
}

const StoredSchema = z.record(z.string(), z.unknown());

export const localDrafts = <Draft>(
  storageKey: string,
  schema: z.ZodType<Draft>,
): DraftStorage<Draft> => ({
  read: () =>
    Object.fromEntries(
      Object.entries(readStored(storageKey, StoredSchema, {})).flatMap(([key, value]) => {
        const parsed = schema.safeParse(value);
        return parsed.success ? [[key, parsed.data]] : [];
      }),
    ),
  write: (drafts) => {
    writeStored(storageKey, drafts);
  },
});

export interface DraftStoreOptions<State, Draft> {
  readonly empty: State;
  readonly storage: DraftStorage<Draft>;
  readonly isBlank: (state: State) => boolean;
  readonly toDraft: (state: State) => Draft | null;
  readonly fromDraft: (draft: Draft) => State;
}

export interface DraftStore<State> {
  readonly use: (key: string) => State;
  readonly of: (key: string) => State;
  readonly patch: (key: string, patch: Partial<State>) => void;
  readonly keepOnly: (isKept: (key: string) => boolean) => void;
  readonly reset: () => void;
  readonly reload: () => void;
}

export const createDraftStore = <State extends object, Draft>({
  empty,
  storage,
  isBlank,
  toDraft,
  fromDraft,
}: DraftStoreOptions<State, Draft>): DraftStore<State> => {
  const restored = (): { readonly states: Keyed<State> } => ({
    states: Object.fromEntries(
      Object.entries(storage.read()).map(([key, draft]) => [key, fromDraft(draft)]),
    ),
  });
  const useStore = create(restored);
  useStore.subscribe(({ states }, previous) => {
    if (states === previous.states) {
      return;
    }
    storage.write(
      Object.fromEntries(
        Object.entries(states).flatMap(([key, state]) => {
          const draft = toDraft(state);
          return draft === null ? [] : [[key, draft]];
        }),
      ),
    );
  });
  return {
    use: (key) => useStore(({ states }) => states[key] ?? empty),
    of: (key) => useStore.getState().states[key] ?? empty,
    patch: (key, patch) => {
      useStore.setState(({ states }) => {
        const { [key]: current = empty, ...rest } = states;
        const next = { ...current, ...patch };
        return { states: isBlank(next) ? rest : { ...rest, [key]: next } };
      });
    },
    keepOnly: (isKept) => {
      const { states } = useStore.getState();
      const kept = Object.entries(states).filter(([key]) => isKept(key));
      if (kept.length === Object.keys(states).length) {
        return;
      }
      useStore.setState({ states: Object.fromEntries(kept) });
    },
    reset: () => {
      useStore.setState({ states: {} });
    },
    reload: () => {
      useStore.setState(restored());
    },
  };
};
