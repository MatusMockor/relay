import type { MailClient } from '@relay/client';
import { buildDemoState, createDemoMailClient, demoIds } from '@relay/client/demo';
import type { AccountId, MailAccount } from '@relay/shared';
import { fireEvent, screen } from '@testing-library/react-native';
import { findRowFor } from '../../../../test/support/inbox-driver';
import { renderApp } from '../../../../test/support/render-app';

const failing = (account: MailAccount, error: string): MailAccount => ({
  ...account,
  status: 'error',
  lastError: `Could not connect to ${account.email}: ${error}`,
});

const clientWithFirstAccount = (error: string): MailClient => {
  const state = buildDemoState(new Date());
  const accounts = state.accounts.map((account, index) =>
    index === 0 ? failing(account, error) : account,
  );
  return createDemoMailClient({ state: { ...state, accounts } });
};

const recordingSyncs = (client: MailClient, synced: (AccountId | undefined)[]): MailClient => ({
  ...client,
  syncNow: (accountId) => {
    synced.push(accountId);
    return client.syncNow(accountId);
  },
});

describe('account error banner', () => {
  it('offers a password fix for a rejected login', async () => {
    await renderApp(clientWithFirstAccount('IMAP authentication failed'));
    await findRowFor('Obed v piatok?');

    expect(await screen.findByText('Účet meno@efabrica.sk sa nevie prihlásiť.')).toBeTruthy();
    expect(screen.queryByText(/meno@gmail.com/)).toBeNull();

    await fireEvent.press(screen.getByRole('button', { name: 'Opraviť heslo' }));

    expect(await screen.findByRole('header', { name: 'Opraviť heslo' })).toBeTruthy();
    expect(screen.getByText(/meno@efabrica\.sk/)).toBeTruthy();
    expect(screen.getByLabelText('Nové heslo')).toHaveDisplayValue('');
  });

  it('retries the sync of an account that failed for another reason', async () => {
    const synced: (AccountId | undefined)[] = [];
    const client = clientWithFirstAccount('IMAP select failed: Mailbox is locked');
    await renderApp(recordingSyncs(client, synced));
    await findRowFor('Obed v piatok?');

    expect(
      await screen.findByText('Účet meno@efabrica.sk sa nepodarilo synchronizovať.'),
    ).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: 'Skúsiť znova' }));

    expect(synced).toEqual([demoIds.account('efa')]);
  });

  it('asks for the new password before checking it', async () => {
    await renderApp(clientWithFirstAccount('IMAP authentication failed'));
    await fireEvent.press(await screen.findByRole('button', { name: 'Opraviť heslo' }));

    await fireEvent.press(await screen.findByRole('button', { name: 'Uložiť heslo' }));

    expect(await screen.findByText('Doplň heslo k schránke.')).toBeTruthy();
  });
});
