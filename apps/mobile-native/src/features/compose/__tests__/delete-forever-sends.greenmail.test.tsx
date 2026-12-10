import { fireEvent, screen } from '@testing-library/react-native';
import {
  expectDelivered,
  sendUnsentReply,
  sentDrafts,
  withoutParent,
} from '../../../../test/support/deleted-thread-sends';
import { REPLY, seedReply, trashedReplyWorld } from '../../../../test/support/deleted-thread-world';
import { launchApp } from '../../../../test/support/recovery-driver';
import { renderApp } from '../../../../test/support/render-app';
import { isArchive } from '../../../../test/support/reply-recovery';
import { flushSends, pressSend, queuedEntry } from '../../../../test/support/send-driver';
import { type Cleanups, newAppProcess } from '../../../../test/support/send-world';
import { resetComposerSessions } from '../composer-sessions';

jest.setTimeout(90_000);

describe('sends around a thread deleted forever, against GreenMail', () => {
  const cleanups: Cleanups = [];

  afterEach(async () => {
    resetComposerSessions();
    for (const cleanup of cleanups.splice(0).reverse()) {
      await cleanup();
    }
  });

  it('sends a queued reply whose parent was deleted forever before the send left', async () => {
    const trashed = await trashedReplyWorld(cleanups, false);
    await seedReply(trashed, 'failed');
    const app = await launchApp(trashed.world);
    const id = await sendUnsentReply(app);

    await app.client.deleteThreadForever(trashed.thread.id);
    expect((await app.services.sends.journal.read(id))?.draft.inReplyToMessageId).toBeNull();
    await flushSends(app.services);

    expect(await screen.findByText('Mail odoslaný')).toBeTruthy();
    await expectDelivered(trashed, app);
  });

  it('sends a reopened reply whose deleted parent was never released before a restart', async () => {
    const trashed = await trashedReplyWorld(cleanups, false);
    const { world, thread } = trashed;
    const entry = await seedReply(trashed, 'failed');
    world.folder.refuseWrite = () => true;
    await world.client.deleteThreadForever(thread.id);
    world.folder.refuseWrite = null;
    expect((await world.services.sends.journal.read(entry.id))?.draft.inReplyToMessageId).toBe(
      entry.draft.inReplyToMessageId,
    );

    const app = await launchApp(world);
    await sendUnsentReply(app);
    await flushSends(app.services);

    expect(await screen.findByText('Mail odoslaný')).toBeTruthy();
    await expectDelivered(trashed, app);
    expect(sentDrafts(trashed).map(({ inReplyToMessageId }) => inReplyToMessageId)).toEqual([
      entry.draft.inReplyToMessageId,
      null,
    ]);
  });

  it('keeps the released draft when the resend without the deleted parent fails', async () => {
    const trashed = await trashedReplyWorld(cleanups, false);
    const { world, thread } = trashed;
    const entry = await seedReply(trashed, 'failed');
    await world.core.deleteThreadForever(thread.id);
    world.tap.refuse('local.send', 1, withoutParent);

    const app = await launchApp(world);
    const id = await sendUnsentReply(app);
    await flushSends(app.services);

    expect(await app.services.sends.journal.read(id)).toMatchObject({
      state: 'failed',
      draft: { inReplyToThreadId: null, inReplyToMessageId: null, body: entry.draft.body },
    });
    await fireEvent.press(
      await screen.findByRole('button', { name: /^Odoslanie zlyhalo.*Otvoriť$/ }),
    );
    await screen.findByRole('button', { name: 'Odoslať' });
    await pressSend();
    await queuedEntry(app.services);
    await flushSends(app.services);
    await expectDelivered(trashed, app);
    expect(sentDrafts(trashed).at(-1)).toEqual({
      inReplyToMessageId: null,
      body: entry.draft.body,
    });
  });

  it('does not archive a surviving thread whose follow-up a deletion cancelled mid-send', async () => {
    const trashed = await trashedReplyWorld(cleanups, true);
    const { world, thread } = trashed;
    await seedReply(trashed, 'failed', REPLY);
    const app = await launchApp(world);
    const id = await sendUnsentReply(app);
    const held = world.tap.holdRequest('local.send');

    const flushing = flushSends(app.services);
    await held.reached;
    await app.client.deleteThreadForever(thread.id);
    expect(await app.services.sends.journal.read(id)).toMatchObject({ replied: null });
    held.release();
    await flushing;

    expect(await screen.findByText('Mail odoslaný')).toBeTruthy();
    await expectDelivered(trashed, app);
    expect(world.tap.calls('local.threads.action').filter(isArchive)).toEqual([]);
  });

  it('does not archive a surviving thread when the cancelled reply is confirmed late', async () => {
    const trashed = await trashedReplyWorld(cleanups, true);
    const { world, thread } = trashed;
    await seedReply(trashed, 'failed', REPLY);
    const app = newAppProcess(world.core, world.folder, world.logs, { sendWatchdogMs: 200 });
    await renderApp(app.client, app.services);
    const id = await sendUnsentReply(app);
    const held = world.tap.holdReply('local.send');

    await flushSends(app.services);
    await held.reached;
    await app.client.deleteThreadForever(thread.id);
    expect(await app.services.sends.journal.read(id)).toMatchObject({ replied: null });
    held.release();

    expect(await screen.findByText(`Mail bol odoslaný: ${REPLY}`)).toBeTruthy();
    await expectDelivered(trashed, app);
    expect(world.tap.calls('local.threads.action').filter(isArchive)).toEqual([]);
  });
});
