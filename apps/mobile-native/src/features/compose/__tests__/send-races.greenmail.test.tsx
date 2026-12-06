import { act, screen, waitFor } from '@testing-library/react-native';
import { renderAppWithActions } from '../../../../test/support/app-with-actions';
import { startNewMail, typeInto } from '../../../../test/support/composer-driver';
import { rotateGreenMailPassword } from '../../../../test/support/greenmail-password';
import { receivedMails } from '../../../../test/support/greenmail-received';
import { renderApp } from '../../../../test/support/render-app';
import {
  flushSends,
  journalEntries,
  openReplyTo,
  pressSend,
  queuedEntry,
  threadIn,
} from '../../../../test/support/send-driver';
import {
  type Cleanups,
  SYNC_TIMEOUT,
  type SendWorld,
  startSendWorld,
} from '../../../../test/support/send-world';
import { resetComposerSessions } from '../composer-sessions';
import { basisOfEntry } from '../journaled-send';

jest.setTimeout(90_000);

const QUESTION = 'Otazka k ponuke';

describe('sends that race other work against GreenMail', () => {
  const cleanups: Cleanups = [];

  afterEach(async () => {
    resetComposerSessions();
    for (const cleanup of cleanups.splice(0).reverse()) {
      await cleanup();
    }
  });

  const writeNewMail = async (world: SendWorld) => {
    await renderApp(world.client, world.services);
    await startNewMail();
    await typeInto('Komu', world.recipient.email);
    await typeInto('Predmet', 'Nova ponuka');
    await typeInto('Text', 'Dobry den, posielam novu ponuku.');
  };

  it('writes an action started while the reply was being journaled with the sending state', async () => {
    const world = await startSendWorld(cleanups, [QUESTION]);
    const thread = await threadIn(world.client, 'inbox', QUESTION);
    expect(thread).toBeDefined();
    if (thread === undefined) {
      return;
    }
    const actions = await renderAppWithActions(world.client, world.services);
    await openReplyTo(QUESTION);
    await typeInto('Text', 'Posielam ponuku.');
    world.folder.refuseWrite = (text) =>
      text.includes('"state":"pending"') && text.includes('"actedAfter":true');
    const held = world.folder.holdWrites();
    const remindAt = new Date(Date.now() + 2 * 86_400_000);

    await pressSend();
    await held.reached;
    await act(async () => {
      actions.current?.remind(thread, remindAt);
      await Promise.resolve();
    });
    await waitFor(async () => {
      expect((await world.core.getThread(thread.id)).thread).toMatchObject({
        state: 'reminder',
        remindAt: remindAt.toISOString(),
      });
    }, SYNC_TIMEOUT);
    held.release();
    await queuedEntry(world.services);
    await rotateGreenMailPassword(world.sender, 'changed-elsewhere');
    await flushSends(world.services);

    expect(await screen.findByText(/^Odoslanie zlyhalo: /)).toBeTruthy();
    const entries = await journalEntries(world.services);
    expect(entries.map(({ state }) => state)).toEqual(['failed']);
    expect(entries[0]?.replied).toMatchObject({ threadId: thread.id, actedAfter: true });
  });

  it('keeps a send out of the unsent list while its first entry is written', async () => {
    const world = await startSendWorld(cleanups);
    await writeNewMail(world);
    const held = world.folder.holdWrites();

    await pressSend();
    await held.reached;
    const activeWhileWriting = world.services.sends.active.snapshot().size;
    held.release();
    await queuedEntry(world.services);

    expect(activeWhileWriting).toBe(1);
  });

  it('sends nothing when the queued attempt was reopened before its commit', async () => {
    const world = await startSendWorld(cleanups);
    await writeNewMail(world);
    await pressSend();
    const entry = await queuedEntry(world.services);
    expect(entry).toBeDefined();
    if (entry === undefined) {
      return;
    }

    await world.services.sends.journal.reopen(entry.id, basisOfEntry(entry));
    await flushSends(world.services);

    expect(await receivedMails(world.recipient)).toEqual([]);
    expect(await journalEntries(world.services)).toEqual([
      expect.objectContaining({ id: entry.id, state: 'reopened' }),
    ]);
    expect(world.logs).toContain(`The send ${entry.id} is no longer pending, so it was not sent`);
  });
});
