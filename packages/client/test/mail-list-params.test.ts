import { demoIds } from '@relay/client/demo';
import { mailListParams } from '@relay/client/mobile';
import { expect, it } from 'vitest';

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

it('lists Spam and Kôš without a split', () => {
  expect(mailListParams({ view: 'trash', scope: 'all', splitId })).toStrictEqual({ view: 'trash' });
  expect(mailListParams({ view: 'spam', scope, splitId })).toStrictEqual({
    view: 'spam',
    accountId: scope,
  });
});
