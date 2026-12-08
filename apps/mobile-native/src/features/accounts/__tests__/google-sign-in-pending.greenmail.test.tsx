import { queryKeys } from '@relay/client/react';
import type { MailAccount } from '@relay/shared';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';
import { openAddAccount, typeInto } from '../../../../test/support/account-form-driver';
import { accountBody } from '../../../../test/support/accounts-world';
import {
  ACCOUNTS_TITLE,
  accountRowLabels,
  openAccountsFromPicker,
} from '../../../../test/support/accounts-driver';
import { currentRouteName, stackRouteNames } from '../../../../test/support/composer-driver';
import { useGoogleAppWorld } from '../../../../test/support/google-app-world';
import { createGreenMailMailbox } from '../../../../test/support/greenmail-mailbox';
import { rootNavigation } from '../../../navigation/root-navigation';

const GOOGLE = 'Prihlásiť sa cez Google';
const GOOGLE_BUSY = 'Prihlasujem cez Google...';
const IMAP = 'Pridať IMAP účet';
const SUBMIT = 'Pokračovať';
const INBOX = 'Doručená pošta';
const DENIED = 'Prístup k pošte v Google účte nebol povolený.';
const MISSING_PASSWORD = 'Doplň heslo k schránke.';
const TIMEOUT = { timeout: 20_000, interval: 100 };

jest.setTimeout(60_000);

describe('Google sign-in while the sheet is open', () => {
  const world = useGoogleAppWorld();

  afterEach(() => {
    jest.clearAllMocks();
  });

  const pressGoogle = async (): Promise<void> => {
    await fireEvent.press(await screen.findByRole('button', { name: GOOGLE }));
  };

  const denyHeldSheet = (): void => {
    world.stub.behavior.auth = 'deny';
    world.sheet.release();
  };

  const sheetClosed = async (closings: number): Promise<void> => {
    await waitFor(() => {
      expect(world.sheet.closings).toBe(closings);
    }, TIMEOUT);
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 100));
    });
  };

  const idleBehindCover = () =>
    waitFor(() => {
      expect(
        screen.queryByRole('button', { name: GOOGLE, includeHiddenElements: true }),
      ).not.toBeNull();
    }, TIMEOUT);

  it('returns to Účty after signing in from Účty', async () => {
    const imap = await createGreenMailMailbox();
    world.cleanups.push(() => imap.remove());
    const { client } = await world.start({
      before: async (core) => {
        await core.createAccount(accountBody(imap, 'IMAP'));
      },
    });
    await openAccountsFromPicker();

    await pressGoogle();

    await waitFor(() => {
      expect(accountRowLabels()).toHaveLength(2);
    }, TIMEOUT);
    expect(screen.getByRole('header', { name: ACCOUNTS_TITLE })).toBeTruthy();
    expect(stackRouteNames()).toEqual(['Main', 'Accounts']);
    expect(screen.getByRole('button', { name: GOOGLE })).not.toBeDisabled();
    expect((await client.listAccounts()).map(({ provider }) => provider).sort()).toEqual([
      'gmail',
      'imap',
    ]);
  });

  it('starts one sign-in on a double tap', async () => {
    const { client } = await world.start();
    world.sheet.hold();
    const button = await screen.findByRole('button', { name: GOOGLE });

    await act(async () => {
      await fireEvent.press(button);
      await fireEvent.press(button);
    });
    world.sheet.release();

    expect(await screen.findByText(INBOX, {}, TIMEOUT)).toBeTruthy();
    expect(stackRouteNames()).toEqual(['Main']);
    expect(world.sheet.openings).toHaveLength(1);
    expect(world.stub.grants).toEqual(['authorization_code']);
    expect(await client.listAccounts()).toHaveLength(1);
  });

  it('keeps the IMAP choice disabled while the sign-in runs', async () => {
    await world.start();
    world.sheet.hold();

    await pressGoogle();

    expect(screen.getByRole('button', { name: GOOGLE_BUSY })).toBeDisabled();
    expect(screen.queryByRole('button', { name: GOOGLE })).toBeNull();
    expect(screen.getByRole('button', { name: IMAP })).toBeDisabled();
    await fireEvent.press(screen.getByRole('button', { name: IMAP }));
    expect(currentRouteName()).toBe('Welcome');

    denyHeldSheet();

    expect(await screen.findByText(DENIED, {}, TIMEOUT)).toBeTruthy();
    expect(screen.getByRole('button', { name: GOOGLE })).not.toBeDisabled();
    expect(screen.getByRole('button', { name: IMAP })).not.toBeDisabled();
    expect(world.sheet.openings).toHaveLength(1);
  });

  it('keeps the IMAP form from submitting while the sign-in runs', async () => {
    await world.start();
    await openAddAccount();
    await typeInto('E-mail', 'jana@gmail.com');
    world.sheet.hold();

    await pressGoogle();

    expect(screen.getByRole('button', { name: GOOGLE_BUSY })).toBeDisabled();
    expect(screen.getByRole('button', { name: SUBMIT })).toBeDisabled();
    await fireEvent(screen.getByLabelText('Meno odosielateľa'), 'submitEditing');
    expect(screen.queryByText(MISSING_PASSWORD)).toBeNull();

    denyHeldSheet();

    expect(await screen.findByText(DENIED, {}, TIMEOUT)).toBeTruthy();
    expect(screen.getByRole('button', { name: SUBMIT })).not.toBeDisabled();
    await fireEvent(screen.getByLabelText('Meno odosielateľa'), 'submitEditing');
    expect(await screen.findByText(MISSING_PASSWORD)).toBeTruthy();
  });

  it('signs in with the Gmail address of the IMAP form as the hint', async () => {
    await world.start();
    await openAddAccount();

    await typeInto('E-mail', ' jana@gmail.com ');
    expect(screen.getByText('Pri IMAP použi heslo aplikácie.')).toBeTruthy();
    await pressGoogle();

    expect(await screen.findByText(INBOX, {}, TIMEOUT)).toBeTruthy();
    const [opening] = world.sheet.openings;
    expect(new URL(opening ?? '').searchParams.get('login_hint')).toBe('jana@gmail.com');
  });

  it('keeps the account but does not navigate after leaving the form', async () => {
    const { queryClient } = await world.start();
    await openAddAccount();
    await typeInto('E-mail', 'jana@gmail.com');
    world.sheet.hold();
    await pressGoogle();

    await act(() => {
      rootNavigation.goBack();
    });
    world.sheet.release();

    await waitFor(() => {
      const accounts = queryClient.getQueryData<readonly MailAccount[]>(queryKeys.accounts());
      expect(accounts?.map(({ provider }) => provider)).toEqual(['gmail']);
    }, TIMEOUT);
    expect(currentRouteName()).toBe('Welcome');
    expect(screen.queryByText(INBOX)).toBeNull();
  });

  it('drops a late problem after leaving the screen', async () => {
    await world.start();
    await pressGoogle();
    await screen.findByText(INBOX, {}, TIMEOUT);
    await openAccountsFromPicker();
    world.sheet.hold();
    await pressGoogle();
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');

    await act(() => {
      rootNavigation.goBack();
    });
    denyHeldSheet();
    await sheetClosed(2);
    await openAccountsFromPicker();

    expect(announce).not.toHaveBeenCalledWith(DENIED);
    expect(screen.queryByText(DENIED)).toBeNull();
    expect(screen.getByRole('button', { name: GOOGLE })).not.toBeDisabled();
  });

  it('announces no late problem while another screen covers Účty', async () => {
    await world.start();
    await pressGoogle();
    await screen.findByText(INBOX, {}, TIMEOUT);
    await openAccountsFromPicker();
    world.sheet.hold();
    await pressGoogle();
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');

    await act(() => {
      rootNavigation.navigate('AddAccount', { origin: 'accounts' });
    });
    denyHeldSheet();
    await idleBehindCover();
    await act(() => {
      rootNavigation.goBack();
    });

    expect(currentRouteName()).toBe('Accounts');
    expect(announce).not.toHaveBeenCalledWith(DENIED);
    expect(screen.queryByText(DENIED)).toBeNull();
    expect(screen.getByRole('button', { name: GOOGLE })).not.toBeDisabled();
  });

  it('does not navigate when another screen covers the form', async () => {
    const { client } = await world.start();
    await openAddAccount();
    await typeInto('E-mail', 'jana@gmail.com');
    world.sheet.hold();
    await pressGoogle();

    await act(() => {
      rootNavigation.navigate('Accounts');
    });
    world.sheet.release();
    await waitFor(async () => {
      expect(await client.listAccounts()).toHaveLength(1);
    }, TIMEOUT);
    await waitFor(() => {
      expect(accountRowLabels()).toHaveLength(1);
    }, TIMEOUT);

    expect(stackRouteNames()).toEqual(['Welcome', 'AddAccount', 'Accounts']);
  });

  it('shows the problem of a failed sign-in', async () => {
    const { client } = await world.start();
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    world.sheet.hold();
    await pressGoogle();

    denyHeldSheet();

    const problem = await screen.findByText(DENIED, {}, TIMEOUT);
    expect(problem.props.accessibilityLiveRegion).toBe('polite');
    expect(announce).toHaveBeenCalledWith(DENIED);
    expect(currentRouteName()).toBe('Welcome');
    expect(await client.listAccounts()).toEqual([]);
  });
});
