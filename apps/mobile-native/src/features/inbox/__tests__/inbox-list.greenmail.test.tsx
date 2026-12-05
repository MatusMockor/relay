import type { MailClient } from '@relay/client';
import { createLocalMailClient } from '@relay/client/local';
import { testInfra } from '@relay/config/test-infra';
import { deliverMail, type GreenMailAccount } from '@relay/local-runtime/testing';
import type { CoreConnection, CoreHostInput } from '@relay/mobile-core';
import { createDevTrust } from '@relay/react-native-node/sockets';
import { routeCommonJsSocketsToShims, TEST_TRUST_PINS } from '@relay/react-native-node/testing';
import { openDatabase } from '@relay/store-sqlite';
import { act, screen, waitFor } from '@testing-library/react-native';
import { runInProcessCore } from '../../../core/run-in-process-core';
import { createGreenMailMailbox } from '../../../../test/support/greenmail-mailbox';
import { reachListEnd } from '../../../../test/support/inbox-driver';
import { memoryPlatform } from '../../../../test/support/memory-platform';
import { renderApp } from '../../../../test/support/render-app';

const { greenmail } = testInfra;
const PAGE_SIZE = 2;
const SUBJECTS = ['Prvá správa', 'Druhá správa', 'Tretia správa'];
const SYNC_TIMEOUT = { timeout: 20_000, interval: 200 };

jest.setTimeout(60_000);

const memoryDatabase: CoreHostInput['openDatabase'] = () =>
  openDatabase(':memory:', { transactionScope: 'explicit' });

const accountBody = (mailbox: GreenMailAccount) => ({
  provider: 'imap' as const,
  email: mailbox.email,
  displayName: 'GreenMail',
  settings: {
    imap: { host: greenmail.host, port: greenmail.imapsPort, secure: true },
    smtp: { host: greenmail.host, port: greenmail.smtpsPort, secure: true },
    username: mailbox.email,
  },
  password: mailbox.password,
});

const pagedBy = (client: MailClient, limit: number): MailClient => ({
  ...client,
  listThreads: (params) => client.listThreads({ ...params, limit }),
});

describe('inbox list against GreenMail', () => {
  const cleanups: (() => Promise<void> | void)[] = [];

  afterEach(async () => {
    for (const cleanup of cleanups.splice(0).reverse()) {
      await cleanup();
    }
  });

  const syncedCore = async (): Promise<{ client: MailClient; connection: CoreConnection }> => {
    const mailbox = await createGreenMailMailbox();
    cleanups.push(() => mailbox.remove());
    for (const subject of SUBJECTS) {
      await deliverMail(mailbox, { from: mailbox.email, subject, text: 'Ahoj' });
    }
    cleanups.push(routeCommonJsSocketsToShims());
    const connection = runInProcessCore(
      memoryPlatform(createDevTrust(TEST_TRUST_PINS)),
      memoryDatabase,
    );
    cleanups.push(() => connection.shutdown());
    await connection.ready;
    const client = createLocalMailClient(connection.bridge);
    const account = await client.createAccount(accountBody(mailbox));
    await client.syncNow(account.id);
    await waitFor(async () => {
      const { items } = await client.listThreads({ view: 'inbox' });
      expect(items).toHaveLength(SUBJECTS.length);
    }, SYNC_TIMEOUT);
    return { client, connection };
  };

  it('keeps loaded rows when the next page fails', async () => {
    const { client, connection } = await syncedCore();

    await renderApp(pagedBy(client, PAGE_SIZE));
    await waitFor(() => {
      expect(screen.getAllByTestId('thread-row')).toHaveLength(PAGE_SIZE);
    }, SYNC_TIMEOUT);

    await connection.shutdown();
    await expect(client.listThreads({ view: 'inbox' })).rejects.toThrow('Jadro aplikácie nebeží.');
    await act(() => {
      reachListEnd();
    });

    expect(await screen.findByText('Ďalšie správy sa nepodarilo načítať')).toBeTruthy();
    expect(screen.getAllByTestId('thread-row')).toHaveLength(PAGE_SIZE);
    expect(screen.queryByText('Poštu sa nepodarilo načítať')).toBeNull();
  });
});
