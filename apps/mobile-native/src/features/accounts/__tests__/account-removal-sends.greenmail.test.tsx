import { ALL_ACCOUNTS_LABEL } from '@relay/client/mobile';
import { screen, waitFor } from '@testing-library/react-native';
import {
  leaveAccounts,
  removeThroughPicker,
} from '../../../../test/support/account-removal-driver';
import { type Cleanups, SYNC_TIMEOUT } from '../../../../test/support/accounts-world';
import { startNewMail, typeInto } from '../../../../test/support/composer-driver';
import { rotateGreenMailPassword } from '../../../../test/support/greenmail-password';
import { receivedMails } from '../../../../test/support/greenmail-received';
import { chooseAccount, findRowFor } from '../../../../test/support/inbox-driver';
import { releaseRenderedApps, renderApp } from '../../../../test/support/render-app';
import {
  flushSends,
  journalEntries,
  pressSend,
  queuedEntry,
  unsentRow,
} from '../../../../test/support/send-driver';
import {
  A_SUBJECT,
  B_NAME,
  restartSession,
  runCleanups,
  startTwoAccounts,
} from '../../../../test/support/two-accounts';
import { findToastAction } from '../../../../test/support/toast-driver';
import { resetComposerSessions } from '../../compose/composer-sessions';

const SUBJECT = 'Objednavka z druheho uctu';
const UNSENT_ROW = `Neodoslaný mail, ${SUBJECT}, Otvoriť`;

jest.setTimeout(90_000);

describe('unsent mail of a removed account against GreenMail', () => {
  const cleanups: Cleanups = [];

  afterEach(async () => {
    resetComposerSessions();
    await runCleanups(cleanups);
  });

  it('discards a failed send of the removed account, also after a restart', async () => {
    const world = await startTwoAccounts(cleanups);
    const { second, session } = world;
    expect(second).not.toBeNull();
    await rotateGreenMailPassword(world.secondMailbox, 'zmenene-heslo');
    await renderApp(session.client, session.services);
    await findRowFor(A_SUBJECT, SYNC_TIMEOUT);
    await chooseAccount(ALL_ACCOUNTS_LABEL, B_NAME);
    await startNewMail();
    await typeInto('Komu', world.firstMailbox.email);
    await typeInto('Predmet', SUBJECT);
    await typeInto('Text', 'Posielam objednavku.');
    await pressSend();
    expect((await queuedEntry(session.services))?.draft.accountId).toBe(second?.id);
    await flushSends(session.services);
    expect(await unsentRow(SUBJECT)).toBeTruthy();
    expect((await journalEntries(session.services)).map(({ state }) => state)).toEqual(['failed']);

    await removeThroughPicker(world.secondMailbox.email, B_NAME);
    await leaveAccounts();

    await waitFor(async () => {
      expect(screen.queryByRole('button', { name: UNSENT_ROW })).toBeNull();
      expect(await journalEntries(session.services)).toEqual([]);
    });
    await releaseRenderedApps();
    await session.stop();
    const restarted = await restartSession(cleanups, world);
    await renderApp(restarted.client, restarted.services);
    expect(await findRowFor(A_SUBJECT, SYNC_TIMEOUT)).toBeTruthy();
    expect(screen.queryByRole('button', { name: UNSENT_ROW })).toBeNull();
    expect(await journalEntries(restarted.services)).toEqual([]);
  });

  it('cancels a queued send of the removed account inside the undo window', async () => {
    const world = await startTwoAccounts(cleanups);
    const { session } = world;
    await renderApp(session.client, session.services);
    await findRowFor(A_SUBJECT, SYNC_TIMEOUT);
    await chooseAccount(ALL_ACCOUNTS_LABEL, B_NAME);
    await startNewMail();
    await typeInto('Komu', world.firstMailbox.email);
    await typeInto('Predmet', SUBJECT);
    await typeInto('Text', 'Posielam objednavku.');
    await pressSend();
    await queuedEntry(session.services);
    expect(await findToastAction('Späť')).toBeTruthy();

    await removeThroughPicker(world.secondMailbox.email, B_NAME);
    await leaveAccounts();

    await waitFor(async () => {
      expect(screen.queryByText('Odosielam mail...')).toBeNull();
      expect(await journalEntries(session.services)).toEqual([]);
    });
    expect(screen.queryByRole('button', { name: /, Späť$/ })).toBeNull();
    await flushSends(session.services);
    expect((await receivedMails(world.firstMailbox)).map(({ subject }) => subject)).toEqual([
      A_SUBJECT,
    ]);
    expect(session.logs.filter((line) => line.includes('no longer pending'))).toEqual([]);
  });
});
