import { screen, waitFor } from '@testing-library/react-native';
import { removeAccountOnScreen } from '../../../../test/support/account-removal-driver';
import { accountRowLabels, openAccountsFromPicker } from '../../../../test/support/accounts-driver';
import { type Cleanups, SYNC_TIMEOUT } from '../../../../test/support/accounts-world';
import { stackRouteNames } from '../../../../test/support/composer-driver';
import { findRowFor } from '../../../../test/support/inbox-driver';
import { ACCOUNTS_CHANNEL } from '../../../../test/support/removal-race-driver';
import { renderApp } from '../../../../test/support/render-app';
import { A_SUBJECT, runCleanups, startTwoAccounts } from '../../../../test/support/two-accounts';

jest.setTimeout(90_000);

describe('the Welcome decision after a removal against GreenMail', () => {
  const cleanups: Cleanups = [];

  afterEach(async () => {
    await runCleanups(cleanups);
  });

  it('returns to Welcome when the core has no account left that the cache still lists', async () => {
    const world = await startTwoAccounts(cleanups);
    const { second } = world;
    expect(second).not.toBeNull();
    if (second === null) {
      return;
    }
    const { core, tap } = world.session;
    await renderApp(world.session.client, world.session.services);
    await findRowFor(A_SUBJECT, SYNC_TIMEOUT);
    await openAccountsFromPicker();
    expect(accountRowLabels()).toHaveLength(2);
    await core.removeAccount(second.id);
    const lists = tap.calls(ACCOUNTS_CHANNEL).length;

    await removeAccountOnScreen(world.firstMailbox.email);

    expect(await screen.findByRole('header', { name: 'Relay' })).toBeTruthy();
    expect(stackRouteNames()).toEqual(['Welcome']);
    expect(tap.calls(ACCOUNTS_CHANNEL).length).toBeGreaterThan(lists);
    expect(await core.listAccounts()).toEqual([]);
  });

  it('keeps Účty from the cache when the fresh account list fails', async () => {
    const world = await startTwoAccounts(cleanups);
    expect(world.second).not.toBeNull();
    await renderApp(world.session.client, world.session.services);
    await findRowFor(A_SUBJECT, SYNC_TIMEOUT);
    await openAccountsFromPicker();
    world.session.tap.refuse(ACCOUNTS_CHANNEL);

    await removeAccountOnScreen(world.secondMailbox.email);

    await waitFor(() => {
      expect(accountRowLabels()).toHaveLength(1);
    });
    expect(stackRouteNames()).not.toContain('Welcome');
  });
});
