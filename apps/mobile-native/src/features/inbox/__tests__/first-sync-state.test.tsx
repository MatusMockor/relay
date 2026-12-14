import { buildDemoState, createDemoMailClient, demoIds } from '@relay/client/demo';
import type { MailAccount, RealtimeEvent, SyncStage } from '@relay/shared';
import { screen, waitFor } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';
import { findRowFor } from '../../../../test/support/inbox-driver';
import { withRealtimeFeed } from '../../../../test/support/realtime-feed';
import { renderApp } from '../../../../test/support/render-app';

const NOW = new Date('2026-12-04T10:00:00.000Z');
const TITLE = 'Načítavam tvoju poštu';
const LINE = 'Prvé načítanie môže chvíľu trvať. Správy sa budú zobrazovať postupne.';
const EMPTY = 'Žiadne správy';
const SYNCING = 'Synchronizujem...';
const ACCOUNT = demoIds.account('efa');

const neverSynced = (status: MailAccount['status']) => (account: MailAccount) => ({
  ...account,
  status,
  lastSyncedAt: null,
});

const emptyState = (fresh: (account: MailAccount) => MailAccount) => {
  const state = buildDemoState(NOW);
  return { ...state, threads: new Map(), archive: new Map(), accounts: state.accounts.map(fresh) };
};

const progress = (processed: number, total: number, stage?: SyncStage): RealtimeEvent => ({
  type: 'sync.progress',
  at: NOW.toISOString(),
  data: { accountId: ACCOUNT, mailboxId: null, phase: 'messages', processed, total, stage },
});

const finished: RealtimeEvent = {
  type: 'account.status',
  at: NOW.toISOString(),
  data: { accountId: ACCOUNT, status: 'connected', lastSyncedAt: NOW.toISOString(), error: null },
};

const firstSyncAnnouncements = (announce: jest.SpyInstance): number =>
  announce.mock.calls.filter(([message]) => message === `${TITLE}. ${LINE}`).length;

describe('first sync state', () => {
  it('asks to wait instead of showing an empty inbox while the first sync runs', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    const feed = withRealtimeFeed(
      createDemoMailClient({ now: () => NOW, state: emptyState(neverSynced('connected')) }),
    );
    await renderApp(feed.client);
    expect(await screen.findByText(EMPTY)).toBeTruthy();

    await feed.emit(progress(1200, 2400, 'inbox'));

    expect(await screen.findByText(TITLE)).toBeTruthy();
    expect(screen.getByText(LINE)).toBeTruthy();
    expect(screen.getByText('Stiahnuté 1 200 z 2 400')).toBeTruthy();
    expect(screen.queryByText(EMPTY)).toBeNull();
    expect(screen.queryByText(SYNCING)).toBeNull();

    await feed.emit(progress(1800, 2400, 'inbox'));

    expect(await screen.findByText('Stiahnuté 1 800 z 2 400')).toBeTruthy();
    expect(firstSyncAnnouncements(announce)).toBe(1);
  });

  it('shows the empty inbox once the first sync finishes without mail', async () => {
    const feed = withRealtimeFeed(
      createDemoMailClient({ now: () => NOW, state: emptyState(neverSynced('connected')) }),
    );
    await renderApp(feed.client);
    expect(await screen.findByText(EMPTY)).toBeTruthy();
    await feed.emit(progress(0, 5, 'inbox'));
    expect(await screen.findByText(TITLE)).toBeTruthy();

    await feed.emit(finished);

    expect(await screen.findByText(EMPTY)).toBeTruthy();
    await waitFor(() => {
      expect(screen.queryByText(TITLE)).toBeNull();
    });
  });

  it('waits for a freshly added account before its first progress arrives', async () => {
    await renderApp(
      createDemoMailClient({ now: () => NOW, state: emptyState(neverSynced('syncing')) }),
    );

    expect(await screen.findByText(TITLE)).toBeTruthy();
    expect(screen.queryByText(/Stiahnuté/)).toBeNull();
    expect(screen.queryByText(EMPTY)).toBeNull();
  });

  it('keeps the empty inbox and the caption during a later sync', async () => {
    const feed = withRealtimeFeed(
      createDemoMailClient({ now: () => NOW, state: emptyState((account) => account) }),
    );
    await renderApp(feed.client);
    expect(await screen.findByText(EMPTY)).toBeTruthy();

    await feed.emit(progress(3, 10));

    expect(await screen.findByText(SYNCING)).toBeTruthy();
    expect(screen.getByText(EMPTY)).toBeTruthy();
    expect(screen.queryByText(TITLE)).toBeNull();
  });

  it('shows arrived rows and the caption while the first sync continues', async () => {
    const feed = withRealtimeFeed(createDemoMailClient());
    await renderApp(feed.client);
    await findRowFor('Obed v piatok?');

    await feed.emit(progress(40, 120, 'backlog'));

    expect(await screen.findByText(SYNCING)).toBeTruthy();
    expect(screen.getByText('Obed v piatok?')).toBeTruthy();
    expect(screen.queryByText(TITLE)).toBeNull();
  });
});
