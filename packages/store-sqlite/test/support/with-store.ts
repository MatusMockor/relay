import type { ScopeStore } from './unit-of-work-scope-cases';

export const withStore = async <Result>(
  create: () => ScopeStore,
  work: (store: ScopeStore) => Promise<Result>,
): Promise<Result> => {
  const store = create();
  try {
    return await work(store);
  } finally {
    store.database.close();
  }
};
