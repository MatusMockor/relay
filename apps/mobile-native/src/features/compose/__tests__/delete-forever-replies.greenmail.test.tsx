import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { REPLY, seedReply, trashedReplyWorld } from '../../../../test/support/deleted-thread-world';
import { launchApp, rowButton } from '../../../../test/support/recovery-driver';
import { isArchive } from '../../../../test/support/reply-recovery';
import {
  flushSends,
  journalEntries,
  pressSend,
  queuedEntry,
  threadIn,
  waitForMails,
} from '../../../../test/support/send-driver';
import { type Cleanups, SYNC_TIMEOUT } from '../../../../test/support/send-world';
import { resetComposerSessions } from '../composer-sessions';

jest.setTimeout(90_000);

describe('replies to a thread deleted forever, against GreenMail', () => {
  const cleanups: Cleanups = [];

  afterEach(async () => {
    resetComposerSessions();
    for (const cleanup of cleanups.splice(0).reverse()) {
      await cleanup();
    }
  });

  it('finishes a delivered reply without an archive when the thread was deleted elsewhere', async () => {
    const trashed = await trashedReplyWorld(cleanups, false);
    const { world, thread } = trashed;
    await seedReply(trashed, 'delivered');
    await world.core.deleteThreadForever(thread.id);

    const app = await launchApp(world);

    await waitFor(async () => {
      expect(await journalEntries(app.services)).toEqual([]);
    }, SYNC_TIMEOUT);
    expect(world.tap.calls('local.threads.action').filter(isArchive)).toEqual([]);
  });

  it('keeps a thread that survives through its Sent reply readable and unarchived', async () => {
    const trashed = await trashedReplyWorld(cleanups, true);
    const { world, thread } = trashed;
    const entry = await seedReply(trashed, 'delivered');

    const deletion = await world.client.deleteThreadForever(thread.id);

    expect(deletion).toMatchObject({ deleted: 1, kept: 1, unknown: 0 });
    expect(await world.services.sends.journal.read(entry.id)).toMatchObject({ replied: null });
    const app = await launchApp(world);
    await waitFor(async () => {
      expect(await journalEntries(app.services)).toEqual([]);
    }, SYNC_TIMEOUT);
    expect(world.tap.calls('local.threads.action').filter(isArchive)).toEqual([]);
    const survived = await world.core.getThread(thread.id);
    expect(survived.messages.map(({ subject }) => subject)).toEqual([REPLY]);
    expect(await threadIn(world.core, 'trash', REPLY)).toBeUndefined();
  });

  it('reopens an unsent reply without the deleted thread and sends it', async () => {
    const trashed = await trashedReplyWorld(cleanups, false);
    const { world, thread } = trashed;
    const entry = await seedReply(trashed, 'failed');

    await world.client.deleteThreadForever(thread.id);

    expect((await world.services.sends.journal.read(entry.id))?.draft).toMatchObject({
      inReplyToThreadId: null,
      inReplyToMessageId: null,
    });
    const app = await launchApp(world);
    await fireEvent.press(await rowButton('Neodoslaný mail', 'Otvoriť', REPLY));
    await screen.findByRole('button', { name: 'Odoslať' });
    await pressSend();
    await queuedEntry(app.services);
    await flushSends(app.services);
    expect(await screen.findByText('Mail odoslaný')).toBeTruthy();
    const [mail] = await waitForMails(world.recipient, 1);
    expect(mail?.subject).toBe(REPLY);
  });

  it('leaves the journal alone when the deletion is refused', async () => {
    const trashed = await trashedReplyWorld(cleanups, false);
    const { world, thread } = trashed;
    const entry = await seedReply(trashed, 'failed');
    await world.core.applyThreadAction(thread.id, { type: 'restore' });
    const before = await world.services.sends.journal.read(entry.id);

    await expect(world.client.deleteThreadForever(thread.id)).rejects.toMatchObject({
      code: 'validation_failed',
    });

    expect(await world.services.sends.journal.read(entry.id)).toEqual(before);
  });
});
