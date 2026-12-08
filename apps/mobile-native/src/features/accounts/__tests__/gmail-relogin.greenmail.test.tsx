import type { MailClient } from '@relay/client';
import { deliverMail } from '@relay/local-runtime/testing';
import { type MailAccount, MailAccountSchema, ThreadIdSchema } from '@relay/shared';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { useGoogleAppWorld } from '../../../../test/support/google-app-world';
import { findRowFor, pullToRefresh } from '../../../../test/support/inbox-driver';

const GOOGLE = 'Prihlásiť sa cez Google';
const SIGN_IN_AGAIN = 'Prihlásiť sa znova';
const FIX_PASSWORD = 'Opraviť heslo';
const OFFLINE = 'Offline - zobrazujem uloženú poštu';
const SYNC_TIMEOUT = { timeout: 20_000, interval: 200 };
const PAST_REFRESH_THRESHOLD_MS = (3600 - 60) * 1000;

jest.setTimeout(90_000);

interface SignedIn {
  readonly client: MailClient;
  readonly account: MailAccount;
}

describe('Gmail re-sign-in against GreenMail', () => {
  const world = useGoogleAppWorld();

  const loginProblem = (): string => `Účet ${world.mailbox.email} sa nevie prihlásiť.`;

  const deliver = (subject: string): Promise<void> =>
    deliverMail(world.mailbox.account, { from: world.mailbox.email, subject, text: 'Ahoj' });

  const signedIn = async (): Promise<SignedIn> => {
    const { client } = await world.start();
    await fireEvent.press(await screen.findByRole('button', { name: GOOGLE }));
    await screen.findByText('Doručená pošta', {}, SYNC_TIMEOUT);
    const [account] = await client.listAccounts();
    return { client, account: MailAccountSchema.parse(account) };
  };

  const storedCredentials = (account: MailAccount) =>
    world.secrets.get(`credentials/${account.id}`);

  const rejectGoogleToken = async (): Promise<void> => {
    world.stub.setRefresh('reject');
    await act(() => world.time.advance(PAST_REFRESH_THRESHOLD_MS));
    await pullToRefresh();
  };

  const rejectGmailLogin = async (): Promise<void> => {
    await act(async () => {
      await world.mailbox.issueAccessToken();
    });
    await pullToRefresh();
    await screen.findByText(loginProblem(), {}, SYNC_TIMEOUT);
  };

  it('asks to sign in again when Google rejects the token', async () => {
    await signedIn();

    await rejectGoogleToken();

    expect(await screen.findByText(loginProblem(), {}, SYNC_TIMEOUT)).toBeTruthy();
    expect(screen.getByRole('button', { name: SIGN_IN_AGAIN })).toBeTruthy();
    expect(screen.queryByRole('button', { name: FIX_PASSWORD })).toBeNull();
    expect(world.stub.grants).toContain('refresh_token');
  });

  it('asks to sign in again when Gmail rejects the login', async () => {
    await signedIn();

    await rejectGmailLogin();

    expect(screen.getByRole('button', { name: SIGN_IN_AGAIN })).toBeTruthy();
    expect(screen.queryByRole('button', { name: FIX_PASSWORD })).toBeNull();
    expect(world.stub.grants).toEqual(['authorization_code']);
  });

  it('signs in again and keeps the account', async () => {
    const { client, account } = await signedIn();
    await deliver('Pred odhlásením');
    await act(() => client.syncNow(account.id));
    await findRowFor('Pred odhlásením', SYNC_TIMEOUT);
    const { items } = await client.listThreads({ view: 'inbox' });
    const threadId = ThreadIdSchema.parse(items[0]?.id);
    const task = await client.createTask({ threadId });
    await rejectGoogleToken();
    await screen.findByText(loginProblem(), {}, SYNC_TIMEOUT);
    await deliver('Medzitým');
    world.keepAccessToken();
    world.stub.setRefresh('approve');

    await fireEvent.press(screen.getByRole('button', { name: SIGN_IN_AGAIN }));

    expect(await findRowFor('Medzitým', SYNC_TIMEOUT)).toBeTruthy();
    await waitFor(async () => {
      expect(screen.queryByText(loginProblem())).toBeNull();
      expect(await client.listAccounts()).toMatchObject([
        { id: account.id, status: 'connected', lastError: null },
      ]);
    }, SYNC_TIMEOUT);
    const tasks = await client.listTasks({ threadId });
    expect(tasks.items.map((item) => item.id)).toEqual([task.id]);
    expect(world.sheet.openings).toHaveLength(2);
    const relogin = new URL(world.sheet.openings[1] ?? '');
    expect(relogin.searchParams.get('login_hint')).toBe(world.mailbox.email);
  });

  it('refuses another Google account on re-sign-in', async () => {
    const { account } = await signedIn();
    await rejectGmailLogin();
    const before = await storedCredentials(account);
    world.stub.setIdentity({ subject: 'google-sub-8', email: world.mailbox.email });

    await fireEvent.press(screen.getByRole('button', { name: SIGN_IN_AGAIN }));

    const mismatch = await screen.findByText(
      `Prihlásil si sa iným Google účtom. Prihlás sa účtom ${world.mailbox.email}.`,
      {},
      SYNC_TIMEOUT,
    );
    expect(mismatch.props.accessibilityLiveRegion).toBe('polite');
    expect(screen.getByText(loginProblem())).toBeTruthy();
    expect(await storedCredentials(account)).toBe(before);
  });

  it('shows offline instead of a login problem when Google cannot be reached', async () => {
    await signedIn();
    await world.stub.pause();
    await act(() => world.time.advance(PAST_REFRESH_THRESHOLD_MS));

    await pullToRefresh();

    expect(await screen.findByText(OFFLINE, {}, SYNC_TIMEOUT)).toBeTruthy();
    expect(screen.queryByTestId('account-error-banner')).toBeNull();
    expect(screen.queryByRole('button', { name: SIGN_IN_AGAIN })).toBeNull();

    world.keepAccessToken();
    await world.stub.resume();
    await deliver('Po výpadku');
    await pullToRefresh();

    expect(await findRowFor('Po výpadku', SYNC_TIMEOUT)).toBeTruthy();
    await waitFor(() => {
      expect(screen.queryByText(OFFLINE)).toBeNull();
    }, SYNC_TIMEOUT);
    expect(world.sheet.openings).toHaveLength(1);
  });
});
