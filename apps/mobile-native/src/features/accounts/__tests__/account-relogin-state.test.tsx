import { type MailClient, MailClientError } from '@relay/client';
import { buildDemoState, createDemoMailClient, demoIds } from '@relay/client/demo';
import { type AccountStatus, GOOGLE_ACCOUNT_MISMATCH, type MailAccount } from '@relay/shared';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { openAccountsFromPicker } from '../../../../test/support/accounts-driver';
import { DemoGoogleSignIn } from '../../../../test/support/demo-google-sign-in';
import { expectNeverHappens } from '../../../../test/support/never-happens';
import { withRealtimeFeed } from '../../../../test/support/realtime-feed';
import { renderApp, testServices } from '../../../../test/support/render-app';

const GMAIL = demoIds.account('os');
const GMAIL_LOGIN = 'Účet meno@gmail.com sa nevie prihlásiť.';
const GMAIL_ROW = 'Osobný, meno@gmail.com, Účet sa nevie prihlásiť';
const SIGN_IN_AGAIN = 'Prihlásiť sa znova';
const GOOGLE = 'Prihlásiť sa cez Google';
const MISMATCH = 'Prihlásil si sa iným Google účtom. Prihlás sa účtom meno@gmail.com.';
const RELOGIN = { accountId: GMAIL, loginHint: 'meno@gmail.com' };
const SIGN_IN_BUSY = 'Prebieha iné prihlásenie. Skús to o chvíľu.';

const rejected = (account: MailAccount): MailAccount => ({
  ...account,
  status: 'error',
  lastError: `Could not connect to ${account.email}: Google token request failed: invalid_grant`,
});

const connected = (account: MailAccount): MailAccount => ({
  ...account,
  status: 'connected',
  lastError: null,
});

interface GmailWorld {
  readonly client: MailClient;
  readonly recover: () => Promise<void>;
  readonly startSync: () => Promise<void>;
  readonly failAgain: () => Promise<void>;
}

const gmailWorld = (): GmailWorld => {
  const state = buildDemoState(new Date());
  const change = (next: (account: MailAccount) => MailAccount): void => {
    state.accounts = state.accounts.map((account) =>
      account.id === GMAIL ? next(account) : account,
    );
  };
  change(rejected);
  const feed = withRealtimeFeed(createDemoMailClient({ state }));
  const announce = (status: AccountStatus): Promise<void> =>
    feed.emit({
      type: 'account.status',
      at: new Date().toISOString(),
      data: { accountId: GMAIL, status, lastSyncedAt: null, error: null },
    });
  return {
    client: feed.client,
    recover: async () => {
      change(connected);
      await announce('connected');
    },
    startSync: async () => {
      change((account) => ({ ...account, status: 'syncing' }));
      await announce('syncing');
    },
    failAgain: async () => {
      change(rejected);
      await announce('error');
    },
  };
};

const renderWithGoogle = async (client: MailClient): Promise<DemoGoogleSignIn> => {
  const google = new DemoGoogleSignIn(client);
  await renderApp(client, testServices(client, { google }));
  return google;
};

const refuseAsAnotherAccount = (google: DemoGoogleSignIn): void => {
  google.refusal = new MailClientError({
    code: 'validation_failed',
    message: GOOGLE_ACCOUNT_MISMATCH,
  });
};

describe('Google re-sign-in state', () => {
  it('does not show an old re-sign-in problem under a later banner failure', async () => {
    const world = gmailWorld();
    const google = await renderWithGoogle(world.client);
    refuseAsAnotherAccount(google);
    await fireEvent.press(await screen.findByRole('button', { name: SIGN_IN_AGAIN }));
    expect(await screen.findByText(MISMATCH)).toBeTruthy();

    await world.recover();
    await waitFor(() => {
      expect(screen.queryByText(GMAIL_LOGIN)).toBeNull();
    });
    await world.failAgain();

    expect(await screen.findByText(GMAIL_LOGIN)).toBeTruthy();
    expect(screen.queryByText(MISMATCH)).toBeNull();
  });

  it('drops the problem of an attempt that settles after the account recovered', async () => {
    const world = gmailWorld();
    const google = await renderWithGoogle(world.client);
    refuseAsAnotherAccount(google);
    google.hold();
    await fireEvent.press(await screen.findByRole('button', { name: SIGN_IN_AGAIN }));
    await waitFor(() => {
      expect(google.requests).toEqual([RELOGIN]);
    });

    await world.recover();
    await waitFor(() => {
      expect(screen.queryByText(GMAIL_LOGIN)).toBeNull();
    });
    await act(() => {
      google.release();
    });
    await world.failAgain();

    expect(await screen.findByText(GMAIL_LOGIN)).toBeTruthy();
    await expectNeverHappens(() => screen.queryByText(MISMATCH) !== null);
  });

  it('keeps the attempt through a sync that fails again and shows its problem', async () => {
    const world = gmailWorld();
    const google = await renderWithGoogle(world.client);
    refuseAsAnotherAccount(google);
    google.hold();
    await fireEvent.press(await screen.findByRole('button', { name: SIGN_IN_AGAIN }));
    await waitFor(() => {
      expect(google.requests).toEqual([RELOGIN]);
    });

    await world.startSync();
    await waitFor(() => {
      expect(screen.queryByText(GMAIL_LOGIN)).toBeNull();
    });
    await world.failAgain();
    expect(await screen.findByText(GMAIL_LOGIN)).toBeTruthy();
    await act(() => {
      google.release();
    });

    expect(await screen.findByText(MISMATCH)).toBeTruthy();
  });

  it('tells an Účty row that another sign-in runs until it ends', async () => {
    const world = gmailWorld();
    const google = await renderWithGoogle(world.client);
    google.hold();
    await fireEvent.press(await screen.findByRole('button', { name: SIGN_IN_AGAIN }));
    await waitFor(() => {
      expect(google.requests).toEqual([RELOGIN]);
    });

    await openAccountsFromPicker();
    await fireEvent.press(screen.getByRole('button', { name: GMAIL_ROW }));

    expect(await screen.findByTestId('account-fix-problem')).toHaveTextContent(SIGN_IN_BUSY);
    expect(google.requests).toEqual([RELOGIN]);
    await act(() => {
      google.release();
    });

    await waitFor(() => {
      expect(screen.queryByText(SIGN_IN_BUSY)).toBeNull();
    });
  });

  it('tells the Google button that another sign-in runs until it ends', async () => {
    const world = gmailWorld();
    const google = await renderWithGoogle(world.client);
    google.hold();
    await fireEvent.press(await screen.findByRole('button', { name: SIGN_IN_AGAIN }));
    await waitFor(() => {
      expect(google.requests).toEqual([RELOGIN]);
    });

    await openAccountsFromPicker();
    await fireEvent.press(screen.getByRole('button', { name: GOOGLE }));

    expect(await screen.findByText(SIGN_IN_BUSY)).toBeTruthy();
    expect(google.requests).toEqual([RELOGIN]);
    await act(() => {
      google.release();
    });

    await waitFor(() => {
      expect(screen.queryByText(SIGN_IN_BUSY)).toBeNull();
    });
  });

  it('clears the re-sign-in problem of an Účty row that recovered', async () => {
    const world = gmailWorld();
    const google = await renderWithGoogle(world.client);
    refuseAsAnotherAccount(google);
    await openAccountsFromPicker();
    await fireEvent.press(screen.getByRole('button', { name: GMAIL_ROW }));
    expect(await screen.findByTestId('account-fix-problem')).toHaveTextContent(MISMATCH);

    await world.recover();

    await waitFor(() => {
      expect(screen.queryByTestId('account-fix-problem')).toBeNull();
    });
    await world.failAgain();
    expect(await screen.findByRole('button', { name: GMAIL_ROW })).toBeTruthy();
    expect(screen.queryByTestId('account-fix-problem')).toBeNull();
  });

  it('lets another sign-in start while the sync after a re-sign-in still runs', async () => {
    const world = gmailWorld();
    const syncs: (string | undefined)[] = [];
    const client: MailClient = {
      ...world.client,
      syncNow: (accountId) => {
        syncs.push(accountId);
        return accountId === GMAIL ? new Promise<void>(() => undefined) : Promise.resolve();
      },
    };
    const google = await renderWithGoogle(client);
    await fireEvent.press(await screen.findByRole('button', { name: SIGN_IN_AGAIN }));
    await waitFor(() => {
      expect(syncs).toContain(GMAIL);
    });

    await openAccountsFromPicker();
    await fireEvent.press(screen.getByRole('button', { name: GOOGLE }));

    await waitFor(() => {
      expect(google.requests).toEqual([RELOGIN, {}]);
    });
  });
});
