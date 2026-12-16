import type { Repositories } from '@relay/engine';
import { z } from 'zod';

export interface ActiveTransaction {
  readonly repositories: Repositories;
  isOpen(): boolean;
}

export interface TransactionScope {
  readonly reentrant: boolean;
  current(): ActiveTransaction | null;
  runWithin<Result>(active: ActiveTransaction, work: () => Promise<Result>): Promise<Result>;
}

export const TransactionScopeKindSchema = z.enum(['async-local', 'explicit']);

export type TransactionScopeKind = z.infer<typeof TransactionScopeKindSchema>;
