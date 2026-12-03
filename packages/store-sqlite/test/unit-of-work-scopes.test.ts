import { describe } from 'vitest';
import type { TransactionScopeKind } from '../src';
import { createTestStore } from './support/test-database';
import { defineUnitOfWorkScopeCases } from './support/unit-of-work-scope-cases';

const SCOPES: readonly TransactionScopeKind[] = ['async-local', 'explicit'];

describe.each(SCOPES)('SqliteUnitOfWork with the %s transaction scope', (scope) => {
  defineUnitOfWorkScopeCases(() => createTestStore(':memory:', { transactionScope: scope }), {
    explicitScope: scope === 'explicit',
  });
});
