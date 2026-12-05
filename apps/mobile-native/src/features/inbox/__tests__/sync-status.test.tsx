import { buildDemoState, createDemoMailClient, demoIds } from '@relay/client/demo';
import type { MailAccount } from '@relay/shared';
import { screen, waitFor } from '@testing-library/react-native';
import { findRowFor } from '../../../../test/support/inbox-driver';
import { withRealtimeFeed } from '../../../../test/support/realtime-feed';
import { renderApp } from '../../../../test/support/render-app';

const SYNCING = 'Synchronizujem...';
const OFFLINE = 'Offline - zobrazujem uloženú poštu';

const unreachable = (account: MailAccount): MailAccount => ({
  ...account,
  status: 'error',
  lastError: `Could not connect to ${account.email}: connect ECONNREFUSED ${account.settings.imap.host}:993`,
});

describe('sync status', () => {
  it('shows syncing while a sync runs', async () => {
    const feed = withRealtimeFeed(createDemoMailClient());
    const accountId = demoIds.account('efa');
    await renderApp(feed.client);
    await findRowFor('Obed v piatok?');

    await feed.emit({
      type: 'sync.progress',
      at: new Date().toISOString(),
      data: { accountId, mailboxId: null, phase: 'messages', processed: 3, total: 10 },
    });

    expect(await screen.findByText(SYNCING)).toBeTruthy();

    await feed.emit({
      type: 'account.status',
      at: new Date().toISOString(),
      data: { accountId, status: 'connected', lastSyncedAt: new Date().toISOString(), error: null },
    });

    await waitFor(() => {
      expect(screen.queryByText(SYNCING)).toBeNull();
    });
  });

  it('shows nothing when idle', async () => {
    await renderApp(createDemoMailClient());
    await findRowFor('Obed v piatok?');

    expect(screen.queryByText(SYNCING)).toBeNull();
    expect(screen.queryByText(OFFLINE)).toBeNull();
  });

  it('shows offline when every account failed to reach its server', async () => {
    const state = buildDemoState(new Date());
    const offline = { ...state, accounts: state.accounts.map(unreachable) };

    await renderApp(createDemoMailClient({ state: offline }));
    await findRowFor('Obed v piatok?');

    expect(await screen.findByText(OFFLINE)).toBeTruthy();
    expect(screen.queryByText(/sa nepodarilo synchronizovať/)).toBeNull();
  });
});
