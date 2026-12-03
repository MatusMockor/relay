import type { ActiveTransaction, TransactionScope } from './transaction-scope';

export const explicitTransactionScope = (): TransactionScope => ({
  current: () => null,
  runWithin: <Result>(_active: ActiveTransaction, work: () => Promise<Result>) => work(),
});
