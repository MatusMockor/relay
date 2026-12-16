import { AsyncLocalStorage } from 'node:async_hooks';
import type { ActiveTransaction, TransactionScope } from './transaction-scope';

class AsyncLocalTransactionScope implements TransactionScope {
  readonly reentrant = true;
  private readonly storage = new AsyncLocalStorage<ActiveTransaction>();

  current(): ActiveTransaction | null {
    const active = this.storage.getStore();
    if (active === undefined || !active.isOpen()) {
      return null;
    }
    return active;
  }

  runWithin<Result>(active: ActiveTransaction, work: () => Promise<Result>): Promise<Result> {
    return this.storage.run(active, work);
  }
}

export const asyncLocalTransactionScope = (): TransactionScope => new AsyncLocalTransactionScope();
