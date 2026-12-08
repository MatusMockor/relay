import type { MailClient } from '@relay/client';
import { buildDemoState, createDemoMailClient, demoIds } from '@relay/client/demo';
import type { MailAccount } from '@relay/shared';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';
import { findRowFor } from '../../../../test/support/inbox-driver';
import { withRealtimeFeed } from '../../../../test/support/realtime-feed';
import { renderApp } from '../../../../test/support/render-app';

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
});
