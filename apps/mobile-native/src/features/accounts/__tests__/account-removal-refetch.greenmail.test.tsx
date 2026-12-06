import { ALL_ACCOUNTS_LABEL } from '@relay/client/mobile';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import {
  leaveAccounts,
  removeAccountOnScreen,
} from '../../../../test/support/account-removal-driver';
import { accountRowLabels, openAccountsFromPicker } from '../../../../test/support/accounts-driver';
import { removeThroughPicker } from '../../../../test/support/account-removal-driver';
import { type Cleanups, SYNC_TIMEOUT } from '../../../../test/support/accounts-world';
import { stackRouteNames } from '../../../../test/support/composer-driver';
import { rotateGreenMailPassword } from '../../../../test/support/greenmail-password';
import { findRowFor } from '../../../../test/support/inbox-driver';
import { ACCOUNTS_CHANNEL } from '../../../../test/support/removal-race-driver';
import { renderApp } from '../../../../test/support/render-app';
import {
  A_NAME,
  A_SUBJECT,
  B_NAME,
  runCleanups,
  startTwoAccounts,
  type TwoAccounts,
} from '../../../../test/support/two-accounts';

jest.setTimeout(90_000);

describe('removing accounts while the accounts refetch fails against GreenMail', () => {
  const cleanups: Cleanups = [];

  afterEach(async () => {
    await runCleanups(cleanups);
  });

  const renderRefusingAccounts = async (world: TwoAccounts): Promise<number> => {
    await renderApp(world.session.client, world.session.services);
    await findRowFor(A_SUBJECT, SYNC_TIMEOUT);
    const lists = world.session.tap.calls(ACCOUNTS_CHANNEL).length;
    world.session.tap.refuse(ACCOUNTS_CHANNEL);
    return lists;
  };

  it('hides a removed account from Účty, the picker and the sender', async () => {
    const world = await startTwoAccounts(cleanups);
    expect(world.second).not.toBeNull();
    const lists = await renderRefusingAccounts(world);
    await openAccountsFromPicker();

    await removeAccountOnScreen(world.secondMailbox.email);

    await waitFor(() => {
      expect(accountRowLabels()).toEqual([`${A_NAME}, ${world.firstMailbox.email}, Hlavný`]);
    });
    expect(world.session.tap.calls(ACCOUNTS_CHANNEL).length).toBeGreaterThan(lists);
    await leaveAccounts();
    await fireEvent.press(screen.getByRole('button', { name: `Účet: ${ALL_ACCOUNTS_LABEL}` }));
    expect(await screen.findByRole('button', { name: A_NAME })).toBeTruthy();
    expect(screen.queryByRole('button', { name: B_NAME })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: A_NAME }));
    await fireEvent.press(await screen.findByRole('button', { name: 'Nový mail' }));
    expect(
      await screen.findByLabelText(`Od: ${A_NAME} (${world.firstMailbox.email})`),
    ).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Od: / })).toBeNull();
  });

  it('returns to Welcome after removing every account while the accounts refetch fails', async () => {
    const world = await startTwoAccounts(cleanups);
    expect(world.second).not.toBeNull();
    await renderRefusingAccounts(world);
    await openAccountsFromPicker();
    await removeAccountOnScreen(world.secondMailbox.email);
    await waitFor(() => {
      expect(accountRowLabels()).toHaveLength(1);
    });

    await removeAccountOnScreen(world.firstMailbox.email);

    expect(await screen.findByRole('header', { name: 'Relay' })).toBeTruthy();
    expect(stackRouteNames()).toEqual(['Welcome']);
  });

  it('hides the error banner of a removed account', async () => {
    const world = await startTwoAccounts(cleanups);
    expect(world.second).not.toBeNull();
    await rotateGreenMailPassword(world.secondMailbox, 'nove-heslo');
    await expect(world.session.core.syncNow(world.second?.id)).rejects.toThrow('authentication');
    const banner = `Účet ${world.secondMailbox.email} sa nevie prihlásiť.`;
    await renderRefusingAccounts(world);
    expect(await screen.findByText(banner, {}, SYNC_TIMEOUT)).toBeTruthy();

    await removeThroughPicker(world.secondMailbox.email);
    await leaveAccounts();

    await waitFor(() => {
      expect(screen.queryByText(banner)).toBeNull();
    });
    expect(await findRowFor(A_SUBJECT)).toBeTruthy();
  });
});
