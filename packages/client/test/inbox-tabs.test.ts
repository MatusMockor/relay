import { type AccountScope, MAIN_TAB_LABEL, splitsInScope } from '@relay/client';
import { AccountIdSchema, type SplitEntry, SplitSchema } from '@relay/shared';
import { describe, expect, it } from 'vitest';

const ACCOUNT_A = AccountIdSchema.parse('account-a');
const ACCOUNT_B = AccountIdSchema.parse('account-b');

const split = (id: string, accountId: string | null, order: number): SplitEntry =>
  SplitSchema.parse({
    id,
    userId: 'user',
    accountId,
    name: id,
    order,
    rules: [{ type: 'jira', projectKeys: [] }],
    exclusive: false,
  });

const FIRST = split('zeta', ACCOUNT_A, 0);
const SECOND = split('shared', null, 1);
const THIRD = split('beta', ACCOUNT_B, 2);
const FOURTH = split('alpha', ACCOUNT_A, 3);

const INPUTS: readonly (readonly SplitEntry[])[] = [
  [FIRST, SECOND, THIRD, FOURTH],
  [FOURTH, THIRD, SECOND, FIRST],
  [THIRD, FIRST, FOURTH, SECOND],
  [SECOND, FOURTH, FIRST, THIRD],
];

const idsInScope = (splits: readonly SplitEntry[], scope: AccountScope): string[] =>
  splitsInScope(splits, scope).map((entry) => entry.id);

describe('inbox tabs', () => {
  it('keeps the splits of the account and the shared ones in their order', () => {
    INPUTS.forEach((splits) => {
      expect(idsInScope(splits, ACCOUNT_A)).toEqual(['zeta', 'shared', 'alpha']);
      expect(idsInScope(splits, ACCOUNT_B)).toEqual(['shared', 'beta']);
    });
  });

  it('keeps every split for all accounts', () => {
    INPUTS.forEach((splits) => {
      expect(idsInScope(splits, 'all')).toEqual(['zeta', 'shared', 'beta', 'alpha']);
    });
  });

  it('leaves its input unchanged', () => {
    const splits = [FOURTH, FIRST, THIRD, SECOND];

    splitsInScope(splits, 'all');

    expect(splits).toEqual([FOURTH, FIRST, THIRD, SECOND]);
  });

  it('names the main tab', () => {
    expect(MAIN_TAB_LABEL).toBe('Dôležité');
  });
});
