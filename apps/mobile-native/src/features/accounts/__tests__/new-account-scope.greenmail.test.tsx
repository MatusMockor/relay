import type { MailClient } from '@relay/client';
import { accountLabel } from '@relay/client/mobile';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { openAccountsFromPicker } from '../../../../test/support/accounts-driver';
import { accountBody } from '../../../../test/support/accounts-world';
import { currentRouteName, stackRouteNames } from '../../../../test/support/composer-driver';
import { useGoogleAppWorld } from '../../../../test/support/google-app-world';
import { createGreenMailMailbox } from '../../../../test/support/greenmail-mailbox';
import { rootNavigation } from '../../../navigation/root-navigation';

const ALL_ACCOUNTS_PILL = 'Účet: Všetky účty';
const ADD_ACCOUNT = 'Pridať účet';
const GOOGLE = 'Prihlásiť sa cez Google';
const DUPLICATE = 'Tento účet už máš pridaný.';
const TIMEOUT = { timeout: 20_000, interval: 100 };

jest.setTimeout(60_000);

describe('scope after a Google sign-in', () => {
  const world = useGoogleAppWorld();

  const startWithImapAccount = async (): Promise<MailClient> => {
    const imap = await createGreenMailMailbox();
    world.cleanups.push(() => imap.remove());
    const { client } = await world.start({
      before: async (core) => {
        await core.createAccount(accountBody(imap, 'IMAP'));
      },
    });
    return client;
  };

  const gmailPill = async (client: MailClient): Promise<string> => {
    const accounts = await client.listAccounts();
    const gmail = accounts.find(({ provider }) => provider === 'gmail');
    expect(gmail).toBeDefined();
    return `Účet: ${gmail === undefined ? '' : accountLabel(gmail, accounts)}`;
  };

  const pressButton = async (name: string): Promise<void> => {
    await fireEvent.press(await screen.findByRole('button', { name }, TIMEOUT));
  };

  const signInFromPicker = async (pill: string): Promise<void> => {
    await pressButton(pill);
    await pressButton(ADD_ACCOUNT);
    await pressButton(GOOGLE);
  };

  it('switches the inbox to a Gmail account added from the account picker', async () => {
    const client = await startWithImapAccount();

    await signInFromPicker(ALL_ACCOUNTS_PILL);

    await waitFor(() => {
      expect(stackRouteNames()).toEqual(['Main']);
    }, TIMEOUT);
    expect(await screen.findByRole('button', { name: await gmailPill(client) })).toBeTruthy();
  });

  it('switches to the Gmail account even after leaving Účty during the sign-in', async () => {
    const client = await startWithImapAccount();
    await openAccountsFromPicker();
    world.sheet.hold();
    await pressButton(GOOGLE);

    await act(() => {
      rootNavigation.goBack();
    });
    world.sheet.release();

    await waitFor(async () => {
      expect(await client.listAccounts()).toHaveLength(2);
    }, TIMEOUT);
    expect(
      await screen.findByRole('button', { name: await gmailPill(client) }, TIMEOUT),
    ).toBeTruthy();
    expect(stackRouteNames()).toEqual(['Main']);
  });

  it('shows a Gmail account added on Účty when going back to the inbox', async () => {
    const client = await startWithImapAccount();
    await openAccountsFromPicker();

    await pressButton(GOOGLE);
    await waitFor(async () => {
      expect(await client.listAccounts()).toHaveLength(2);
    }, TIMEOUT);
    await waitFor(() => {
      expect(currentRouteName()).toBe('Accounts');
    }, TIMEOUT);
    await act(() => {
      rootNavigation.goBack();
    });

    expect(await screen.findByRole('button', { name: await gmailPill(client) })).toBeTruthy();
  });

  it('keeps Všetky účty for the first Gmail account added on Welcome', async () => {
    await world.start();

    await pressButton(GOOGLE);

    expect(await screen.findByRole('button', { name: ALL_ACCOUNTS_PILL }, TIMEOUT)).toBeTruthy();
    expect(stackRouteNames()).toEqual(['Main']);
  });

  it('keeps the scope when the Gmail account is already added', async () => {
    const client = await startWithImapAccount();
    await signInFromPicker(ALL_ACCOUNTS_PILL);
    await waitFor(() => {
      expect(stackRouteNames()).toEqual(['Main']);
    }, TIMEOUT);
    await pressButton(await gmailPill(client));
    await pressButton('Všetky účty');
    await screen.findByRole('button', { name: ALL_ACCOUNTS_PILL }, TIMEOUT);

    await signInFromPicker(ALL_ACCOUNTS_PILL);

    expect(await screen.findByText(DUPLICATE, {}, TIMEOUT)).toBeTruthy();
    await act(() => {
      rootNavigation.goBack();
    });
    expect(await screen.findByRole('button', { name: ALL_ACCOUNTS_PILL }, TIMEOUT)).toBeTruthy();
    expect(await client.listAccounts()).toHaveLength(2);
  });
});
