// @vitest-environment jsdom
import { demoIds } from '@relay/client/demo';
import { afterEach, describe, expect, it } from 'vitest';
import {
  MAX_RECENT_SEARCHES,
  readRecentSearches,
  rememberSearch,
} from '../src/features/search/recent-searches';
import {
  searchListParams,
  serverSearchRequest,
  toggleChip,
} from '../src/features/search/search-filters';
import { DEFAULT_SEARCH_FILTERS } from '../src/state/search-filters';

describe('search filters', () => {
  const folder = {
    kind: 'mailbox',
    mailboxId: demoIds.folder('fl', 'faktury'),
    accountId: demoIds.account('fl'),
  } as const;

  it('searches every folder by default', () => {
    expect(searchListParams(DEFAULT_SEARCH_FILTERS, ' dph ', folder, 'all')).toEqual({
      view: 'inbox',
      everywhere: true,
      accountId: undefined,
      q: 'dph',
      searchField: undefined,
      hasAttachment: undefined,
      unread: undefined,
    });
  });

  it('maps every chip to the list and server parameters', () => {
    const filters = ['folder', 'subject', 'hasAttachment', 'unread'].reduce(
      (current, chip) =>
        toggleChip(current, chip as 'folder' | 'subject' | 'hasAttachment' | 'unread'),
      DEFAULT_SEARCH_FILTERS,
    );
    const account = demoIds.account('fl');

    expect(searchListParams(filters, 'dph', folder, account)).toEqual({
      view: 'mailbox',
      mailboxId: folder.mailboxId,
      accountId: account,
      q: 'dph',
      searchField: 'subject',
      hasAttachment: true,
      unread: true,
    });
    expect(serverSearchRequest(filters, ' dph ', account, 'r1')).toEqual({
      requestId: 'r1',
      q: 'dph',
      accountId: account,
      searchField: 'subject',
      hasAttachment: true,
      unread: true,
    });
    expect(toggleChip(toggleChip(filters, 'from'), 'from').field).toBeNull();
    expect(toggleChip(filters, 'everywhere').scope).toBe('everywhere');
  });
});

describe('recent searches', () => {
  afterEach(() => {
    window.localStorage.clear();
  });

  it('keeps the newest eight searches without duplicates', () => {
    Array.from({ length: 10 }, (_, index) => `hľadanie ${String(index)}`).forEach(rememberSearch);
    rememberSearch('  HLADANIE 5 ');
    rememberSearch(' ');

    const recent = readRecentSearches();
    expect(recent).toHaveLength(MAX_RECENT_SEARCHES);
    expect(recent[0]).toBe('HLADANIE 5');
    expect(recent.filter((item) => item.toLowerCase().endsWith('5'))).toHaveLength(1);
  });

  it('ignores a broken stored value', () => {
    window.localStorage.setItem('relay.search.recent', '{"nie": "pole"}');

    expect(readRecentSearches()).toEqual([]);
  });
});
