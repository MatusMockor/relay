import { waitFor } from '@testing-library/react-native';
import { startNewMail, typeInto } from '../../../../test/support/composer-driver';
import { expectQuestionOnlyIn, isArchive, QUESTION } from '../../../../test/support/reply-recovery';
import { renderApp } from '../../../../test/support/render-app';
import {
  flushSends,
  journalEntries,
  openReplyTo,
  pressSend,
  queuedEntry,
  waitForMails,
} from '../../../../test/support/send-driver';
import { type Cleanups, startSendWorld } from '../../../../test/support/send-world';
import { resetComposerSessions } from '../composer-sessions';

jest.setTimeout(90_000);

const SUBJECT = 'Nova ponuka';

describe('writing a delivered send against GreenMail', () => {
  const cleanups: Cleanups = [];

  afterEach(async () => {
    resetComposerSessions();
    for (const cleanup of cleanups.splice(0).reverse()) {
      await cleanup();
    }
  });

  it('leaves an entry reopened during the send as it is when the reply confirms the mail', async () => {
    const world = await startSendWorld(cleanups);
    await renderApp(world.client, world.services);
    await startNewMail();
    await typeInto('Komu', world.recipient.email);
    await typeInto('Predmet', SUBJECT);
    await typeInto('Text', 'Dobry den, posielam novu ponuku.');
    await pressSend();
    const entry = await queuedEntry(world.services);
    const id = entry?.id ?? '';
    const messageIdHeader = entry?.messageIdHeader ?? '';
    const held = world.tap.holdReply('local.send');

    const flushed = flushSends(world.services);
    await held.reached;
    const reopened = await world.services.sends.journal.reopen(id, {
      messageIdHeader,
      states: ['sending'],
    });
    expect(reopened.kind).toBe('reopened');
    held.release();
    await flushed;

    await waitFor(() => {
      expect(world.logs).toContain(`The delivered send ${id} no longer matches its journal entry`);
    });
    expect((await journalEntries(world.services)).map(({ state }) => state)).toEqual(['reopened']);
    expect(await waitForMails(world.recipient, 1)).toHaveLength(1);
  });

  it('keeps an entry that changed while the follow-up of its delivered send ran', async () => {
    const world = await startSendWorld(cleanups, [QUESTION]);
    await renderApp(world.client, world.services);
    await openReplyTo(QUESTION);
    await typeInto('Text', 'Posielam ponuku.');
    await pressSend();
    const id = (await queuedEntry(world.services))?.id ?? '';
    const held = world.tap.holdReply('local.threads.action', isArchive);

    const flushed = flushSends(world.services);
    await held.reached;
    await world.services.sends.journal.transition(id, 'reopened');
    held.release();
    await flushed;

    await expectQuestionOnlyIn(world, 'archive');
    expect((await journalEntries(world.services)).map(({ state }) => state)).toEqual(['reopened']);
  });
});
