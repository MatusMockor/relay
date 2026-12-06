import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { startNewMail, typeInto } from '../../../../test/support/composer-driver';
import {
  draftFor,
  earlierJournal,
  launchApp,
  maybeSentRow,
  newMessageId,
  resumeApp,
  SUBJECT,
  seedEntry,
} from '../../../../test/support/recovery-driver';
import {
  flushSends,
  journalEntries,
  pressSend,
  queuedEntry,
  unsentRow,
} from '../../../../test/support/send-driver';
import { type Cleanups, type SendWorld, startSendWorld } from '../../../../test/support/send-world';
import { appendToSent } from '../../../../test/support/sent-folder';
import { appToasts } from '../../../ui/toasts';
import { resetComposerSessions } from '../composer-sessions';
import { showUncertain } from '../send-cards';
import { OPEN_LABEL, OPEN_STALE, SAVE_FAILED } from '../send-texts';

jest.setTimeout(90_000);

describe('reopening a send that changes meanwhile against GreenMail', () => {
  const cleanups: Cleanups = [];

  afterEach(async () => {
    resetComposerSessions();
    appToasts.reset();
    for (const cleanup of cleanups.splice(0).reverse()) {
      await cleanup();
    }
  });

  const worldWithSentFolder = async (): Promise<SendWorld> => {
    const world = await startSendWorld(cleanups);
    await appendToSent(world, newMessageId(world), 'Iny mail');
    return world;
  };

  it('does not reopen a send that a lookup marked delivered while it was opening', async () => {
    const world = await worldWithSentFolder();
    const entry = await seedEntry(world, { state: 'uncertain' });
    const app = await launchApp(world);
    const row = await maybeSentRow();
    const held = world.tap.holdRequest('local.accounts.list');

    await fireEvent.press(row);
    await held.reached;
    const looked = { messageIdHeader: entry.messageIdHeader, state: 'uncertain' } as const;
    expect(await earlierJournal(world).transitionIf(entry.id, looked, 'delivered')).toBe(true);
    held.release();

    expect(await screen.findByText(OPEN_STALE)).toBeTruthy();
    expect(screen.queryByRole('header', { name: 'Nový mail' })).toBeNull();
    expect(await journalEntries(app.services)).toEqual([
      expect.objectContaining({ id: entry.id, state: 'delivered' }),
    ]);
  });

  it('retires the Otvoriť card of a send that a lookup found in Odoslané', async () => {
    const world = await worldWithSentFolder();
    const app = await launchApp(world);
    const messageIdHeader = newMessageId(world);
    const entry = await seedEntry(world, { state: 'uncertain', messageIdHeader });
    const mail = {
      session: {
        content: draftFor(world),
        recipientText: '',
        initial: { content: draftFor(world), recipientText: '' },
      },
      thread: null,
    };
    const attempt = {
      id: entry.id,
      mail,
      subject: SUBJECT,
      messageIdHeader,
      replied: null,
      warn: true,
    };
    showUncertain(app.services.sends, attempt);
    expect(appToasts.toasts().map(({ action }) => action?.label)).toContain(OPEN_LABEL);

    await appendToSent(world, messageIdHeader);
    await resumeApp();

    expect(await screen.findByText(`Mail bol odoslaný: ${SUBJECT}`)).toBeTruthy();
    expect(appToasts.toasts().map(({ action }) => action?.label)).not.toContain(OPEN_LABEL);
  });

  it('saves the edits made after a failed reopen once the journal can be written', async () => {
    const world = await startSendWorld(cleanups);
    const app = await launchApp(world);
    await startNewMail();
    await typeInto('Komu', `${world.recipient.email}, `);
    await typeInto('Predmet', SUBJECT);
    await typeInto('Text', 'Prvy text');
    await pressSend();
    await queuedEntry(app.services);
    world.folder.makeReadOnly();
    await flushSends(app.services);
    await fireEvent.press(await unsentRow(SUBJECT));
    expect(await screen.findByText(SAVE_FAILED)).toBeTruthy();

    world.folder.makeWritable();
    await typeInto('Text', 'Upraveny text');

    await waitFor(async () => {
      const entries = await journalEntries(app.services);
      expect(entries.map(({ state, draft }) => [state, draft.body])).toEqual([
        ['reopened', 'Upraveny text'],
      ]);
    });
  });
});
