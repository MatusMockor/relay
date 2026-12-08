import { OFFLINE_NOTE } from '@relay/client';
import type { MailClient } from '@relay/client';
import { createLocalMailClient } from '@relay/client/local';
import { testInfra } from '@relay/config/test-infra';
import { deliverMail, type GreenMailAccount } from '@relay/local-runtime/testing';
import type { CoreHostInput } from '@relay/mobile-core';
import { createDevTrust } from '@relay/react-native-node/sockets';
import { routeCommonJsSocketsToShims, TEST_TRUST_PINS } from '@relay/react-native-node/testing';
import { openDatabase } from '@relay/store-sqlite';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { appendToFolder } from '../../../../e2e/support/imap-append';
import { settleModal } from '../../../../test/support/composer-driver';
import { createGreenMailMailbox } from '../../../../test/support/greenmail-mailbox';
import { rowFor } from '../../../../test/support/inbox-driver';
import { memoryPlatform } from '../../../../test/support/memory-platform';
import { renderApp } from '../../../../test/support/render-app';
import { openSearchTab, typeSearch } from '../../../../test/support/search-driver';
import {
  rowLabels,
  SERVER_TITLE,
  serverRowLabels,
  serverSection,
} from '../../../../test/support/server-search-driver';
import type { CoreTap } from '../../../../test/support/core-tap';
import { SEARCH_CHANNEL } from '../../../../test/support/removal-race-driver';
import { runTappedInProcessCore } from '../../../../test/support/tapped-in-process-core';

const { greenmail } = testInfra;
const OLD_SUBJECT = 'Objednávka kalamár na sklad';
const OLD_TEXT = 'Prosím objednať tri fľaše čierneho atramentu.';
const RECENT_SUBJECT = 'Dnešná porada';
const DAY_MS = 86_400_000;
const OTHER_FOLDERS = ['Archive', 'Sent', 'Projekty', 'Faktury', 'Zmluvy'];
const SYNC_TIMEOUT = { timeout: 20_000, interval: 200 };
const SEARCH_TIMEOUT = { timeout: 30_000, interval: 200 };

jest.setTimeout(90_000);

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

const encodedWord = (text: string): string =>
  `=?UTF-8?B?${Buffer.from(text, 'utf8').toString('base64')}?=`;

const oldMail = (mailbox: GreenMailAccount, date: Date): string =>
  [
    `From: Sklad <sklad@relay.test>`,
    `To: ${mailbox.email}`,
    `Subject: ${encodedWord(OLD_SUBJECT)}`,
    `Date: ${date.toUTCString()}`,
    `Message-ID: <kalamar-${String(date.getTime())}@relay.test>`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=utf-8',
    'Content-Transfer-Encoding: 8bit',
    '',
    OLD_TEXT,
    '',
  ].join('\r\n');

const folderMail = (mailbox: GreenMailAccount, folder: string): string =>
  [
    'From: Archiv <archiv@relay.test>',
    `To: ${mailbox.email}`,
    `Subject: Priečinok ${folder}`,
    `Date: ${new Date().toUTCString()}`,
    `Message-ID: <folder-${folder}-${String(Date.now())}@relay.test>`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=utf-8',
    'Content-Transfer-Encoding: 8bit',
    '',
    'Obsah priečinka.',
    '',
  ].join('\r\n');

describe('search on the mail server against GreenMail', () => {
  const cleanups: (() => Promise<void> | void)[] = [];

  afterEach(async () => {
    for (const cleanup of cleanups.splice(0).reverse()) {
      await cleanup();
    }
  });

  const syncedCore = async (): Promise<{
    client: MailClient;
    tap: CoreTap;
    removeMailbox: () => Promise<void>;
  }> => {
    const mailbox = await createGreenMailMailbox();
    const removal = (): Promise<void> => mailbox.remove();
    cleanups.push(removal);
    const sent = new Date(Date.now() - 400 * DAY_MS);
    await appendToFolder(mailbox, 'INBOX', oldMail(mailbox, sent), { internalDate: sent });
    for (const folder of OTHER_FOLDERS) {
      await appendToFolder(mailbox, folder, folderMail(mailbox, folder));
    }
    await deliverMail(mailbox, { from: mailbox.email, subject: RECENT_SUBJECT, text: 'Ahoj' });
    cleanups.push(routeCommonJsSocketsToShims());
    const { connection, tap } = runTappedInProcessCore(
      memoryPlatform(createDevTrust(TEST_TRUST_PINS)),
      memoryDatabase,
      null,
      {},
      undefined,
      { historyCadence: { startDelayMs: 3_600_000 } },
    );
    cleanups.push(() => connection.shutdown());
    await connection.ready;
    const client = createLocalMailClient(connection.bridge);
    const account = await client.createAccount(accountBody(mailbox));
    await client.syncNow(account.id);
    await waitFor(async () => {
      const { items } = await client.listThreads({ view: 'inbox' });
      expect(items.map(({ subject }) => subject)).toEqual([RECENT_SUBJECT]);
    }, SYNC_TIMEOUT);
    const found = await client.listThreads({ view: 'inbox', everywhere: true, q: 'kalamár' });
    expect(found.items).toEqual([]);
    const removeMailbox = (): Promise<void> => {
      cleanups.splice(cleanups.indexOf(removal), 1);
      return mailbox.remove();
    };
    return { client, tap, removeMailbox };
  };

  it('finds older mail on the server and opens it', async () => {
    const { client, tap } = await syncedCore();
    const answer = tap.holdReply(SEARCH_CHANNEL);
    await renderApp(client);
    await openSearchTab();

    await typeSearch('kalamár');

    await answer.reached;
    await waitFor(() => {
      expect(rowLabels()).toEqual([expect.stringContaining(OLD_SUBJECT)]);
    }, SEARCH_TIMEOUT);
    expect(serverRowLabels()).toEqual([]);
    answer.release();
    await waitFor(() => {
      expect(serverRowLabels()).toEqual([expect.stringContaining(OLD_SUBJECT)]);
    }, SEARCH_TIMEOUT);
    expect(screen.getByRole('header', { name: SERVER_TITLE })).toBeTruthy();
    expect(screen.getAllByTestId('thread-row')).toHaveLength(1);

    await fireEvent.press(rowFor(OLD_SUBJECT));
    await settleModal();

    expect(await screen.findByRole('header', { name: OLD_SUBJECT })).toBeTruthy();
    expect(await screen.findByText(OLD_TEXT, { exact: false }, SYNC_TIMEOUT)).toBeTruthy();
  });

  it('shows the offline note when the server cannot be reached', async () => {
    const { client, removeMailbox } = await syncedCore();
    await removeMailbox();
    await renderApp(client);
    await openSearchTab();

    await typeSearch('kalamár');

    expect(await screen.findByText(OFFLINE_NOTE, {}, SEARCH_TIMEOUT)).toBeTruthy();
    expect(serverSection()).not.toBeNull();
    expect(serverRowLabels()).toEqual([]);
  });
});
