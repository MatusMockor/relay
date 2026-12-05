import type { MailClient } from '@relay/client';
import { createLocalMailClient } from '@relay/client/local';
import { testInfra } from '@relay/config/test-infra';
import {
  deliverMail,
  type GreenMailAccount,
  MemorySecretStore,
} from '@relay/local-runtime/testing';
import type { CoreHostInput } from '@relay/mobile-core';
import { createDevTrust } from '@relay/react-native-node/sockets';
import { routeCommonJsSocketsToShims, TEST_TRUST_PINS } from '@relay/react-native-node/testing';
import type { MailAccount } from '@relay/shared';
import { openDatabase } from '@relay/store-sqlite';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { runInProcessCore } from '../../../core/run-in-process-core';
import { createGreenMailMailbox } from '../../../../test/support/greenmail-mailbox';
import {
  type ImapPasswordGate,
  startImapPasswordGate,
} from '../../../../test/support/imap-password-gate';
import { findRowFor } from '../../../../test/support/inbox-driver';
import { memoryPlatform } from '../../../../test/support/memory-platform';
import { renderApp } from '../../../../test/support/render-app';

const { greenmail } = testInfra;
const SYNC_TIMEOUT = { timeout: 20_000, interval: 200 };
const LOGIN_FAILED = 'Prihlásenie zlyhalo. Skontroluj e-mail a heslo.';
const NEW_MAIL = 'Po zmene hesla';

jest.setTimeout(60_000);

const memoryDatabase: CoreHostInput['openDatabase'] = () =>
  openDatabase(':memory:', { transactionScope: 'explicit' });

const accountBody = (mailbox: GreenMailAccount, gate: ImapPasswordGate) => ({
  provider: 'imap' as const,
  email: mailbox.email,
  displayName: 'GreenMail',
  settings: {
    imap: { host: gate.host, port: gate.port, secure: true },
    smtp: { host: greenmail.host, port: greenmail.smtpsPort, secure: true },
    username: mailbox.email,
  },
  password: mailbox.password,
});

const storedSecrets = async (secrets: MemorySecretStore): Promise<string> => {
  const values = await Promise.all(secrets.keys().map((key) => secrets.get(key)));
  return values.join('\n');
};

const accountOf = async (client: MailClient, account: MailAccount): Promise<MailAccount> => {
  const accounts = await client.listAccounts();
  const found = accounts.find((candidate) => candidate.id === account.id);
  expect(found).toBeDefined();
  return found ?? account;
};

describe('fix password against GreenMail', () => {
  const cleanups: (() => Promise<void> | void)[] = [];

  afterEach(async () => {
    for (const cleanup of cleanups.splice(0).reverse()) {
      await cleanup();
    }
  });

  it('fixes the password from the account error banner', async () => {
    const original = await createGreenMailMailbox();
    cleanups.push(() => original.remove());
    const gate = await startImapPasswordGate(original.password);
    cleanups.push(() => gate.close());
    const secrets = new MemorySecretStore();
    let restoreSockets = routeCommonJsSocketsToShims();
    cleanups.push(() => {
      restoreSockets();
    });
    const connection = runInProcessCore(
      memoryPlatform(createDevTrust([...TEST_TRUST_PINS, gate.pin]), [], secrets),
      memoryDatabase,
    );
    cleanups.push(() => connection.shutdown());
    await connection.ready;
    const client = createLocalMailClient(connection.bridge);
    const account = await client.createAccount(accountBody(original, gate));
    await client.syncNow(account.id);
    await waitFor(async () => {
      expect((await accountOf(client, account)).lastSyncedAt).not.toBeNull();
    }, SYNC_TIMEOUT);

    await original.remove();
    const renewed = await createGreenMailMailbox(original.email);
    cleanups.push(() => renewed.remove());
    gate.accept(renewed.password);
    restoreSockets();
    await deliverMail(renewed, { from: renewed.email, subject: NEW_MAIL, text: 'Ahoj' });
    restoreSockets = routeCommonJsSocketsToShims();
    await expect(client.syncNow(account.id)).rejects.toThrow('IMAP authentication failed');
    expect((await accountOf(client, account)).status).toBe('error');

    await renderApp(client);

    expect(
      await screen.findByText(`Účet ${original.email} sa nevie prihlásiť.`, {}, SYNC_TIMEOUT),
    ).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Opraviť heslo' }));
    await fireEvent.changeText(await screen.findByLabelText('Nové heslo'), 'zle-heslo');
    await fireEvent.press(screen.getByRole('button', { name: 'Uložiť heslo' }));

    expect(await screen.findByText(`IMAP: ${LOGIN_FAILED}`, {}, SYNC_TIMEOUT)).toBeTruthy();
    expect(screen.getByText(`SMTP: ${LOGIN_FAILED}`)).toBeTruthy();
    const afterWrong = await storedSecrets(secrets);
    expect(afterWrong).toContain(original.password);
    expect(afterWrong).not.toContain('zle-heslo');

    await fireEvent.changeText(screen.getByLabelText('Nové heslo'), renewed.password);
    await fireEvent.press(screen.getByRole('button', { name: 'Uložiť heslo' }));

    expect(await findRowFor(NEW_MAIL, SYNC_TIMEOUT)).toBeTruthy();
    await waitFor(() => {
      expect(screen.queryByText(/sa nevie prihlásiť/)).toBeNull();
    }, SYNC_TIMEOUT);
    expect(await storedSecrets(secrets)).toContain(renewed.password);
  });
});
