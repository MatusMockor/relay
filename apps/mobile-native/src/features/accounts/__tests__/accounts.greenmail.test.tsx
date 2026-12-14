import { ALL_ACCOUNTS_LABEL } from '@relay/client/mobile';
import { testInfra } from '@relay/config/test-infra';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import {
  fillAccount,
  fillServers,
  type ServerEntry,
  submitAccount,
} from '../../../../test/support/account-form-driver';
import {
  leaveAccounts,
  pressRemove,
  removeAccountOnScreen,
  removeThroughPicker,
} from '../../../../test/support/account-removal-driver';
import {
  ACCOUNTS_TITLE,
  accountRowLabels,
  openAccountsFromPicker,
  REMOVE_FAILED_PREFIX,
} from '../../../../test/support/accounts-driver';
import { type Cleanups, SYNC_TIMEOUT } from '../../../../test/support/accounts-world';
import {
  currentRouteName,
  pressAlertButton,
  stackRouteNames,
} from '../../../../test/support/composer-driver';
import { findRowFor, queryRowFor } from '../../../../test/support/inbox-driver';
import { credentialKeyOf } from '../../../../test/support/refusing-secret-store';
import { releaseRenderedApps, renderApp } from '../../../../test/support/render-app';
import {
  A_NAME,
  A_SUBJECT,
  B_NAME,
  B_SUBJECT,
  restartSession,
  runCleanups,
  startTwoAccounts,
  storedAccounts,
  type TwoAccounts,
} from '../../../../test/support/two-accounts';

const { greenmail } = testInfra;
const CONNECT_TIMEOUT = { timeout: 20_000 };
const IMAPS: ServerEntry = {
  host: greenmail.host,
  port: String(greenmail.imapsPort),
  security: 'TLS',
};
const SMTPS: ServerEntry = {
  host: greenmail.host,
  port: String(greenmail.smtpsPort),
  security: 'TLS',
};
const LOGIN_FAILED = 'Prihlásenie zlyhalo. Skontroluj e-mail a heslo.';

jest.setTimeout(90_000);

describe('Účty against GreenMail', () => {
  const cleanups: Cleanups = [];

  afterEach(async () => {
    await runCleanups(cleanups);
  });

  const renderWorld = async (world: TwoAccounts): Promise<void> => {
    await renderApp(world.session.client, world.session.services);
    await findRowFor(A_SUBJECT, SYNC_TIMEOUT);
  };

  const openForm = async (): Promise<void> => {
    await openAccountsFromPicker();
    await fireEvent.press(screen.getByRole('button', { name: 'Pridať IMAP účet' }));
    await screen.findByLabelText('E-mail');
  };

  it('adds a second account and returns to Účty', async () => {
    const world = await startTwoAccounts(cleanups, { secondAdded: false });
    await renderWorld(world);
    await openForm();

    await fillAccount(world.secondMailbox.email, world.secondMailbox.password);
    await fillServers(IMAPS, SMTPS);
    await submitAccount();

    await waitFor(() => {
      expect(accountRowLabels()).toHaveLength(2);
    }, CONNECT_TIMEOUT);
    expect(screen.getByRole('header', { name: ACCOUNTS_TITLE })).toBeTruthy();
    expect(stackRouteNames()).toEqual(['Main', 'Accounts']);
    const added = (await world.session.core.listAccounts()).find(
      ({ email }) => email === world.secondMailbox.email,
    );
    expect(added).toBeDefined();
    await leaveAccounts();
    expect(await findRowFor(B_SUBJECT, SYNC_TIMEOUT)).toBeTruthy();
    expect(queryRowFor(A_SUBJECT)).toBeNull();
    await fireEvent.press(
      screen.getByRole('button', { name: `Účet: ${added?.displayName ?? ''}` }),
    );
    expect(await screen.findByRole('button', { name: A_NAME })).toBeTruthy();
    expect(screen.getByRole('button', { name: added?.displayName ?? '' })).toBeSelected();
  });

  it('refuses an account that is already added', async () => {
    const world = await startTwoAccounts(cleanups, { secondAdded: false });
    await renderWorld(world);
    await openForm();
    const before = await storedAccounts(world);
    expect(before.accountIds).toEqual([world.first.id]);
    expect(before.secrets.map(([key]) => key)).toEqual([credentialKeyOf(world.first.id)]);

    await fillAccount(world.firstMailbox.email, world.firstMailbox.password);
    await fillServers(IMAPS, SMTPS);
    await submitAccount();

    expect(await screen.findByText('Tento účet už máš pridaný.', {}, CONNECT_TIMEOUT)).toBeTruthy();
    expect(currentRouteName()).toBe('AddAccount');
    expect(await storedAccounts(world)).toEqual(before);
  });

  it('refuses a wrong password for the second account', async () => {
    const world = await startTwoAccounts(cleanups, { secondAdded: false });
    await renderWorld(world);
    await openForm();
    const before = await storedAccounts(world);
    expect(before.accountIds).toEqual([world.first.id]);
    expect(before.secrets.map(([key]) => key)).toEqual([credentialKeyOf(world.first.id)]);

    await fillAccount(world.secondMailbox.email, 'zle-heslo');
    await fillServers(IMAPS, SMTPS);
    await submitAccount();

    expect(await screen.findByText(`IMAP: ${LOGIN_FAILED}`, {}, CONNECT_TIMEOUT)).toBeTruthy();
    expect(currentRouteName()).toBe('AddAccount');
    expect(await storedAccounts(world)).toEqual(before);
  });

  it('removes an account with its mail and Keychain secret', async () => {
    const world = await startTwoAccounts(cleanups);
    expect(world.second).not.toBeNull();
    const secretKey = credentialKeyOf(world.second?.id ?? '');
    await renderWorld(world);
    await openAccountsFromPicker();

    await pressAlertButton(await pressRemove(world.secondMailbox.email), 'Zrušiť');

    expect(accountRowLabels()).toHaveLength(2);
    expect(await world.session.core.listAccounts()).toHaveLength(2);
    expect(world.secrets.keys()).toContain(secretKey);

    await removeAccountOnScreen(world.secondMailbox.email);

    await waitFor(() => {
      expect(accountRowLabels()).toEqual([`${A_NAME}, ${world.firstMailbox.email}, Hlavný`]);
    });
    expect(world.secrets.keys()).not.toContain(secretKey);
    await leaveAccounts();
    expect(await findRowFor(A_SUBJECT)).toBeTruthy();
    expect(queryRowFor(B_SUBJECT)).toBeNull();
  });

  it('keeps the account when its secret cannot be deleted', async () => {
    const world = await startTwoAccounts(cleanups);
    expect(world.second).not.toBeNull();
    const secretKey = credentialKeyOf(world.second?.id ?? '');
    world.secrets.refuseDeleteOf = secretKey;
    await renderWorld(world);
    await openAccountsFromPicker();

    await removeAccountOnScreen(world.secondMailbox.email);

    expect(
      await screen.findByText(`${REMOVE_FAILED_PREFIX}Nastala neočakávaná chyba.`),
    ).toBeTruthy();
    expect(world.session.logs.some((line) => line.startsWith('Removing an account failed'))).toBe(
      true,
    );
    expect(accountRowLabels()).toHaveLength(2);
    expect(await world.session.core.listAccounts()).toHaveLength(2);
    expect(world.secrets.keys()).toContain(secretKey);
    await leaveAccounts();
    expect(queryRowFor(B_SUBJECT)).not.toBeNull();

    world.secrets.refuseDeleteOf = null;
    await removeThroughPicker(world.secondMailbox.email);

    await waitFor(() => {
      expect(accountRowLabels()).toHaveLength(1);
    });
    expect(world.secrets.keys()).not.toContain(secretKey);
  });

  it('promotes the next account to primary', async () => {
    const world = await startTwoAccounts(cleanups);
    expect(world.second).not.toBeNull();
    await renderWorld(world);

    await removeThroughPicker(world.firstMailbox.email);

    await waitFor(() => {
      expect(accountRowLabels()).toEqual([`${B_NAME}, ${world.secondMailbox.email}, Hlavný`]);
    });
    await leaveAccounts();
    expect(screen.getByRole('button', { name: `Účet: ${ALL_ACCOUNTS_LABEL}` })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Nový mail' }));
    expect(
      await screen.findByLabelText(`Od: ${B_NAME} (${world.secondMailbox.email})`),
    ).toBeTruthy();
  });

  it('keeps the removal after a restart', async () => {
    const world = await startTwoAccounts(cleanups);
    expect(world.second).not.toBeNull();
    await renderWorld(world);
    await removeThroughPicker(world.secondMailbox.email);
    await waitFor(() => {
      expect(accountRowLabels()).toHaveLength(1);
    });

    await releaseRenderedApps();
    await world.session.stop();
    const session = await restartSession(cleanups, world);
    await renderApp(session.client, session.services);

    expect(await findRowFor(A_SUBJECT, SYNC_TIMEOUT)).toBeTruthy();
    expect(queryRowFor(B_SUBJECT)).toBeNull();
    expect((await session.core.listAccounts()).map(({ email }) => email)).toEqual([
      world.firstMailbox.email,
    ]);
    await openAccountsFromPicker();
    expect(accountRowLabels()).toEqual([`${A_NAME}, ${world.firstMailbox.email}, Hlavný`]);
  });

  it('returns to Welcome after the last account is removed', async () => {
    const world = await startTwoAccounts(cleanups, { secondAdded: false });
    await renderWorld(world);

    await removeThroughPicker(world.firstMailbox.email);

    expect(await screen.findByRole('header', { name: 'Relay' })).toBeTruthy();
    expect(stackRouteNames()).toEqual(['Welcome']);
    expect(await world.session.core.listAccounts()).toEqual([]);
  });
});
