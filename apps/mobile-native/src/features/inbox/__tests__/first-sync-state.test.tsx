import { buildDemoState, createDemoMailClient, demoIds } from '@relay/client/demo';
import type { MailAccount, RealtimeEvent, SyncStage } from '@relay/shared';
import { screen, waitFor } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';
import { chooseFolder, findRowFor } from '../../../../test/support/inbox-driver';
import { withRealtimeFeed } from '../../../../test/support/realtime-feed';
import { renderApp } from '../../../../test/support/render-app';

const NOW = new Date('2026-12-04T10:00:00.000Z');
const TITLE = 'Načítavam tvoju poštu';
const LINE = 'Prvé načítanie môže chvíľu trvať. Správy sa budú zobrazovať postupne.';
const EMPTY = 'Žiadne správy';
const SYNCING = 'Synchronizujem...';
const ACCOUNT = demoIds.account('efa');

const neverSynced =
  (status: MailAccount['status'] = 'connected') =>
  (account: MailAccount): MailAccount => ({ ...account, status, lastSyncedAt: null });

const synced = (account: MailAccount): MailAccount => account;

const emptyState = (fresh: (account: MailAccount) => MailAccount) => {
  const state = buildDemoState(NOW);
  return { ...state, threads: new Map(), archive: new Map(), accounts: state.accounts.map(fresh) };
};

const progress = (stage?: SyncStage): RealtimeEvent => ({
  type: 'sync.progress',
  at: NOW.toISOString(),
  data: { accountId: ACCOUNT, mailboxId: null, phase: 'messages', processed: 3, total: 10, stage },
});

const finished: RealtimeEvent = {
  type: 'account.status',
  at: NOW.toISOString(),
  data: { accountId: ACCOUNT, status: 'connected', lastSyncedAt: NOW.toISOString(), error: null },
};

const announcementsOf = (announce: jest.SpyInstance, text: string): number =>
  announce.mock.calls.filter(([message]) => message === text).length;

describe('first sync state', () => {
  it('asks a freshly added account to wait instead of showing an empty inbox', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    const feed = withRealtimeFeed(
      createDemoMailClient({ now: () => NOW, state: emptyState(neverSynced()) }),
    );
    await renderApp(feed.client);

    expect(await screen.findByText(TITLE)).toBeTruthy();
    expect(screen.getByText(LINE)).toBeTruthy();

    await feed.emit(progress('inbox'));

    expect(screen.getByText(TITLE)).toBeTruthy();
    expect(screen.queryByText(EMPTY)).toBeNull();
    expect(screen.queryByText(SYNCING)).toBeNull();
    expect(announcementsOf(announce, `${TITLE}. ${LINE}`)).toBe(1);
    expect(announcementsOf(announce, EMPTY)).toBe(0);
  });

  it('shows the empty inbox once the first sync finishes without mail', async () => {
    const state = emptyState(neverSynced('syncing'));
    const feed = withRealtimeFeed(createDemoMailClient({ now: () => NOW, state }));
    await renderApp(feed.client);
    expect(await screen.findByText(TITLE)).toBeTruthy();

    state.accounts = state.accounts.map((account) => ({
      ...account,
      status: 'connected',
      lastSyncedAt: NOW.toISOString(),
    }));
    await feed.emit(finished);

    expect(await screen.findByText(EMPTY)).toBeTruthy();
    await waitFor(() => {
      expect(screen.queryByText(TITLE)).toBeNull();
    });
  });

  it('shows the empty inbox for a never synced account that failed', async () => {
    await renderApp(
      createDemoMailClient({ now: () => NOW, state: emptyState(neverSynced('error')) }),
    );

    expect(await screen.findByText(EMPTY)).toBeTruthy();
    expect(screen.queryByText(TITLE)).toBeNull();
  });

  it('keeps the empty inbox and the caption while a synced account syncs', async () => {
    const feed = withRealtimeFeed(
      createDemoMailClient({ now: () => NOW, state: emptyState(synced) }),
    );
    await renderApp(feed.client);
    expect(await screen.findByText(EMPTY)).toBeTruthy();

    await feed.emit(progress('folders'));

    expect(await screen.findByText(SYNCING)).toBeTruthy();
    expect(screen.getByText(EMPTY)).toBeTruthy();
    expect(screen.queryByText(TITLE)).toBeNull();
  });

  it('shows the normal empty state in other folders during the first sync', async () => {
    await renderApp(createDemoMailClient({ now: () => NOW, state: emptyState(neverSynced()) }));
    expect(await screen.findByText(TITLE)).toBeTruthy();

    await chooseFolder('Doručená pošta', 'Pripomenuté');

    expect(await screen.findByText(EMPTY)).toBeTruthy();
    expect(screen.queryByText(TITLE)).toBeNull();
  });

  it('shows arrived rows and the caption while the first sync continues', async () => {
    const state = buildDemoState(new Date());
    const feed = withRealtimeFeed(
      createDemoMailClient({ state: { ...state, accounts: state.accounts.map(neverSynced()) } }),
    );
    await renderApp(feed.client);
    await findRowFor('Obed v piatok?');

    await feed.emit(progress('backlog'));

    expect(await screen.findByText(SYNCING)).toBeTruthy();
    expect(screen.getByText('Obed v piatok?')).toBeTruthy();
    expect(screen.queryByText(TITLE)).toBeNull();
  });
});
