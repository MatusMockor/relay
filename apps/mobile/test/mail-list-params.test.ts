import { demoIds } from '@relay/client/demo';
import { expect, it } from 'vitest';
import { mailListParams } from '../src/mail/mail-list-params';

const splitId = demoIds.split('jira');
const scope = demoIds.account('efa');

it('sends the split only for the inbox', () => {
  expect(mailListParams({ view: 'inbox', scope, splitId })).toStrictEqual({
    view: 'inbox',
    accountId: scope,
    splitId,
  });
  expect(mailListParams({ view: 'sent', scope, splitId })).toStrictEqual({
    view: 'sent',
    accountId: scope,
  });
});

it('sends no account for all accounts and no split for Dôležité', () => {
  expect(mailListParams({ view: 'inbox', scope: 'all', splitId: null })).toStrictEqual({
    view: 'inbox',
  });
});
