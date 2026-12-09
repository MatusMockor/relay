import { type MailClient, MailClientError } from '@relay/client';
import { buildDemoState, createDemoMailClient, demoIds } from '@relay/client/demo';
import { GOOGLE_ACCOUNT_MISMATCH, type MailAccount } from '@relay/shared';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';
import { openAccountsFromPicker } from '../../../../test/support/accounts-driver';
import { DemoGoogleSignIn } from '../../../../test/support/demo-google-sign-in';
import { demoClientWith } from '../../../../test/support/demo-threads';
import { findRowFor } from '../../../../test/support/inbox-driver';
import { withRealtimeFeed } from '../../../../test/support/realtime-feed';
import { renderApp, testServices } from '../../../../test/support/render-app';

const LOGIN_FAILED = 'IMAP authentication failed';
const EFABRICA_LOGIN = 'Účet meno@efabrica.sk sa nevie prihlásiť.';

const failing = (account: MailAccount, lastError: string): MailAccount => ({
  ...account,
  status: 'error',
  lastError,
});

const connectFailure = (account: MailAccount, reason: string): MailAccount =>
  failing(account, `Could not connect to ${account.email}: ${reason}`);

const clientWithFirstAccount = (
  fail: (account: MailAccount) => MailAccount,
): { client: MailClient; failSecond: () => void } => {
  const state = buildDemoState(new Date());
  const failingState = {
    ...state,
    accounts: state.accounts.map((account, index) => (index === 0 ? fail(account) : account)),
  };
  return {
    client: createDemoMailClient({ state: failingState }),
    failSecond: () => {
      failingState.accounts = failingState.accounts.map((account, index) =>
        index === 2 ? connectFailure(account, LOGIN_FAILED) : account,
      );
    },
  };
};

const clientFailingWith = (reason: string): MailClient =>
  clientWithFirstAccount((account) => connectFailure(account, reason)).client;

const GMAIL = demoIds.account('os');
const GMAIL_LOGIN = 'Účet meno@gmail.com sa nevie prihlásiť.';
const SIGN_IN_AGAIN = 'Prihlásiť sa znova';
const GMAIL_ROW = 'Osobný, meno@gmail.com, Účet sa nevie prihlásiť';
const GOOGLE = 'Prihlásiť sa cez Google';

const gmailFailingWith = (tokenReason: string): MailClient =>
  demoClientWith((state) => {
    state.accounts = state.accounts.map((account) =>
      account.id === GMAIL
        ? connectFailure(account, `Google token request failed: ${tokenReason}`)
        : account,
    );
  });

const renderWithGoogle = async (client: MailClient): Promise<DemoGoogleSignIn> => {
  const google = new DemoGoogleSignIn(client);
  await renderApp(client, testServices(client, { google }));
  return google;
};

describe('account error banner', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('offers a password fix for a rejected login', async () => {
    await renderApp(clientFailingWith(LOGIN_FAILED));
    await findRowFor('Obed v piatok?');

    expect(await screen.findByText(EFABRICA_LOGIN)).toBeTruthy();
    expect(screen.queryByText(/meno@gmail.com/)).toBeNull();

    await fireEvent.press(screen.getByRole('button', { name: 'Opraviť heslo' }));

    expect(await screen.findByRole('header', { name: 'Opraviť heslo' })).toBeTruthy();
    expect(screen.getByText(/meno@efabrica\.sk/)).toBeTruthy();
    expect(screen.getByLabelText('Nové heslo')).toHaveDisplayValue('');
  });

  it('offers a password fix when the stored password is missing', async () => {
    const { client } = clientWithFirstAccount((account) =>
      failing(account, `No credentials stored for account ${account.email}`),
    );
    await renderApp(client);

    expect(await screen.findByText(EFABRICA_LOGIN)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Opraviť heslo' })).toBeTruthy();
  });

  it('announces each newly failing account once', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    announce.mockClear();
    const { client, failSecond } = clientWithFirstAccount((account) =>
      connectFailure(account, LOGIN_FAILED),
    );
    const feed = withRealtimeFeed(client);
    await renderApp(feed.client);
    await screen.findByText(EFABRICA_LOGIN);

    failSecond();
    await feed.emit({
      type: 'account.status',
      at: new Date().toISOString(),
      data: { accountId: demoIds.account('fl'), status: 'error', lastSyncedAt: null, error: null },
    });

    expect(await screen.findByText('Účet meno@studio.sk sa nevie prihlásiť.')).toBeTruthy();
    const bannerCalls = announce.mock.calls.filter(([text]) => text.startsWith('Účet '));
    expect(bannerCalls).toEqual([[EFABRICA_LOGIN], ['Účet meno@studio.sk sa nevie prihlásiť.']]);
  });

  it('asks for the new password before checking it', async () => {
    await renderApp(clientFailingWith(LOGIN_FAILED));
    await fireEvent.press(await screen.findByRole('button', { name: 'Opraviť heslo' }));

    await fireEvent.press(await screen.findByRole('button', { name: 'Uložiť heslo' }));

    expect(await screen.findByText('Doplň heslo k schránke.')).toBeTruthy();
  });

  it('leaves the password fix when the account is removed', async () => {
    const client = clientFailingWith(LOGIN_FAILED);
    await renderApp(client);
    await fireEvent.press(await screen.findByRole('button', { name: 'Opraviť heslo' }));
    await screen.findByRole('header', { name: 'Opraviť heslo' });

    await act(() => client.removeAccount(demoIds.account('efa')));

    await waitFor(() => {
      expect(screen.queryByRole('header', { name: 'Opraviť heslo' })).toBeNull();
    });
    expect(await screen.findByRole('button', { name: 'Priečinok: Doručená pošta' })).toBeTruthy();
    expect(screen.queryByText(EFABRICA_LOGIN)).toBeNull();
  });

  it('offers Prihlásiť sa znova for a Gmail login problem', async () => {
    const client = gmailFailingWith('invalid_grant');
    const google = await renderWithGoogle(client);

    expect(await screen.findByText(GMAIL_LOGIN)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Opraviť heslo' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Skúsiť znova' })).toBeNull();

    await fireEvent.press(screen.getByRole('button', { name: SIGN_IN_AGAIN }));

    await waitFor(() => {
      expect(google.requests).toEqual([{ accountId: GMAIL, loginHint: 'meno@gmail.com' }]);
    });
  });

  it('offers no action for a Google configuration problem', async () => {
    await renderWithGoogle(gmailFailingWith('invalid_client'));

    expect(
      await screen.findByText(
        'Prihlásenie cez Google pre meno@gmail.com je v tejto verzii aplikácie nesprávne nastavené.',
      ),
    ).toBeTruthy();
    expect(screen.queryByText(GMAIL_LOGIN)).toBeNull();
    ['Prihlásiť sa znova', 'Skúsiť znova', 'Opraviť heslo'].forEach((name) => {
      expect(screen.queryByRole('button', { name })).toBeNull();
    });
  });

  it('keeps Opraviť heslo for an IMAP login problem', async () => {
    await renderWithGoogle(clientFailingWith(LOGIN_FAILED));

    expect(await screen.findByText(EFABRICA_LOGIN)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Opraviť heslo' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: SIGN_IN_AGAIN })).toBeNull();
  });

  it('opens the sign-in from the Účty row of a Gmail account', async () => {
    const client = gmailFailingWith('invalid_grant');
    const google = await renderWithGoogle(client);
    await openAccountsFromPicker();

    await fireEvent.press(screen.getByRole('button', { name: GMAIL_ROW }));

    await waitFor(() => {
      expect(google.requests).toEqual([{ accountId: GMAIL, loginHint: 'meno@gmail.com' }]);
    });
    expect(screen.getByHintText('Otvorí prihlásenie cez Google')).toBeTruthy();
  });

  it('shows a failed re-sign-in from Účty at the Gmail row', async () => {
    const client = gmailFailingWith('invalid_grant');
    const google = await renderWithGoogle(client);
    google.refusal = new MailClientError({
      code: 'validation_failed',
      message: GOOGLE_ACCOUNT_MISMATCH,
    });
    google.hold();
    await openAccountsFromPicker();
    const row = screen.getByRole('button', { name: GMAIL_ROW });

    await fireEvent.press(row);

    expect(await screen.findByText('Prihlasujem cez Google...')).toBeTruthy();
    expect(screen.getByRole('button', { name: GMAIL_ROW })).toBeDisabled();
    expect(screen.getByRole('button', { name: GOOGLE })).not.toBeDisabled();
    await act(() => {
      google.release();
    });
    const mismatch = 'Prihlásil si sa iným Google účtom. Prihlás sa účtom meno@gmail.com.';
    const shown = await screen.findByTestId('account-fix-problem');
    expect(shown).toHaveTextContent(mismatch);
    expect(shown.props.accessibilityLiveRegion).toBe('polite');
    expect(screen.getAllByText(mismatch)).toHaveLength(1);
    expect(screen.queryByText('Prihlasujem cez Google...')).toBeNull();
  });

  it('runs one sign-in at a time', async () => {
    const client = gmailFailingWith('invalid_grant');
    const google = await renderWithGoogle(client);
    google.hold();
    await openAccountsFromPicker();

    await fireEvent.press(screen.getByRole('button', { name: GMAIL_ROW }));
    await screen.findByText('Prihlasujem cez Google...');
    await fireEvent.press(screen.getByRole('button', { name: GOOGLE }));

    expect(google.requests).toEqual([{ accountId: GMAIL, loginHint: 'meno@gmail.com' }]);
    await act(() => {
      google.release();
    });
  });

  it('starts the next sign-in after a refused re-sign-in', async () => {
    const client = gmailFailingWith('invalid_grant');
    const google = await renderWithGoogle(client);
    google.refusal = new MailClientError({ code: 'provider_error', message: 'Gmail refused' });
    await openAccountsFromPicker();
    await fireEvent.press(screen.getByRole('button', { name: GMAIL_ROW }));
    await screen.findByTestId('account-fix-problem');

    await fireEvent.press(screen.getByRole('button', { name: GOOGLE }));

    await waitFor(() => {
      expect(google.requests).toEqual([{ accountId: GMAIL, loginHint: 'meno@gmail.com' }, {}]);
    });
  });
});
