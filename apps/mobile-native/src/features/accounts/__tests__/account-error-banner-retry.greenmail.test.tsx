import { createLocalMailClient } from '@relay/client/local';
import { testInfra } from '@relay/config/test-infra';
import { deliverMail, type GreenMailAccount } from '@relay/local-runtime/testing';
import type { CoreHostInput } from '@relay/mobile-core';
import { createDevTrust } from '@relay/react-native-node/sockets';
import {
  GREENMAIL_CERT_PEM,
  routeCommonJsSocketsToShims,
  TEST_TRUST_PINS,
} from '@relay/react-native-node/testing';
import { openDatabase } from '@relay/store-sqlite';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { runInProcessCore } from '../../../core/run-in-process-core';
import { createGreenMailMailbox } from '../../../../test/support/greenmail-mailbox';
import { findRowFor } from '../../../../test/support/inbox-driver';
import { memoryPlatform } from '../../../../test/support/memory-platform';
import { renderApp } from '../../../../test/support/render-app';
import { startSwitchableProxy } from '../../../../test/support/switchable-proxy';

const { greenmail } = testInfra;
const SYNC_TIMEOUT = { timeout: 20_000, interval: 200 };
const SUBJECT = 'Po výpadku';

jest.setTimeout(60_000);

const memoryDatabase: CoreHostInput['openDatabase'] = () =>
  openDatabase(':memory:', { transactionScope: 'explicit' });

const accountBody = (mailbox: GreenMailAccount, imapPort: number) => ({
  provider: 'imap' as const,
  email: mailbox.email,
  displayName: 'GreenMail',
  settings: {
    imap: { host: '127.0.0.1', port: imapPort, secure: true },
    smtp: { host: greenmail.host, port: greenmail.smtpsPort, secure: true },
    username: mailbox.email,
  },
  password: mailbox.password,
});

describe('account error banner retry against GreenMail', () => {
  const cleanups: (() => Promise<void> | void)[] = [];

  afterEach(async () => {
    for (const cleanup of cleanups.splice(0).reverse()) {
      await cleanup();
    }
  });

  it('syncs an account that failed for another reason again', async () => {
    const mailbox = await createGreenMailMailbox();
    cleanups.push(() => mailbox.remove());
    await deliverMail(mailbox, { from: mailbox.email, subject: SUBJECT, text: 'Ahoj' });
    const proxy = await startSwitchableProxy(greenmail.host, greenmail.imapsPort);
    cleanups.push(() => proxy.close());
    cleanups.push(routeCommonJsSocketsToShims());
    const trust = createDevTrust([
      ...TEST_TRUST_PINS,
      { port: proxy.port, certificatePem: GREENMAIL_CERT_PEM },
    ]);
    const connection = runInProcessCore(memoryPlatform(trust), memoryDatabase);
    cleanups.push(() => connection.shutdown());
    await connection.ready;
    const client = createLocalMailClient(connection.bridge);
    const account = await client.createAccount(accountBody(mailbox, proxy.port));
    proxy.drop();
    await client.syncNow(account.id).catch(() => undefined);
    await renderApp(client);
    const problem = `Účet ${mailbox.email} sa nepodarilo synchronizovať.`;
    expect(await screen.findByText(problem, {}, SYNC_TIMEOUT)).toBeTruthy();

    proxy.pass();
    await fireEvent.press(screen.getByRole('button', { name: 'Skúsiť znova' }));

    expect(await findRowFor(SUBJECT, SYNC_TIMEOUT)).toBeTruthy();
    await waitFor(async () => {
      expect(await client.listAccounts()).toMatchObject([{ status: 'connected', lastError: null }]);
    }, SYNC_TIMEOUT);
    await waitFor(() => {
      expect(screen.queryByText(problem)).toBeNull();
    });
  });
});
