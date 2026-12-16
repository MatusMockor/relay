import type { ActiveTransaction, TransactionScope } from './transaction-scope';

export const explicitTransactionScope = (): TransactionScope => ({
  reentrant: false,
  current: () => null,
  runWithin: <Result>(_active: ActiveTransaction, work: () => Promise<Result>) => work(),
});
