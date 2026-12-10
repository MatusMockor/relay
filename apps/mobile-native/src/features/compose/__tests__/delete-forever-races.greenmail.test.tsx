import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { pressAlertButton, spyOnAlert } from '../../../../test/support/composer-driver';
import { deleteForeverButton } from '../../../../test/support/delete-forever-driver';
import {
  expectDelivered,
  sendUnsentReply,
  sentDrafts,
} from '../../../../test/support/deleted-thread-sends';
import {
  REPLY,
  seedReply,
  TRASHED,
  trashedReplyWorld,
} from '../../../../test/support/deleted-thread-world';
import { chooseFolder, findRowFor } from '../../../../test/support/inbox-driver';
import { launchApp } from '../../../../test/support/recovery-driver';
import { RecordingBackgroundTime } from '../../../../test/support/recording-background-time';
import { renderApp } from '../../../../test/support/render-app';
import { isArchive } from '../../../../test/support/reply-recovery';
import { flushSends } from '../../../../test/support/send-driver';
import { type Cleanups, newAppProcess, SYNC_TIMEOUT } from '../../../../test/support/send-world';
import { resetComposerSessions } from '../composer-sessions';

jest.setTimeout(90_000);

const deleteInTrash = async (): Promise<void> => {
  const alert = spyOnAlert();
  await chooseFolder('Doručená pošta', 'Kôš');
  await fireEvent.press(await findRowFor(TRASHED, SYNC_TIMEOUT));
  await screen.findByRole('header', { name: TRASHED });
  await fireEvent.press(deleteForeverButton());
  await pressAlertButton(alert, 'Vymazať natrvalo');
};

describe('sends racing a deletion forever, against GreenMail', () => {
  const cleanups: Cleanups = [];

  afterEach(async () => {
    resetComposerSessions();
    for (const cleanup of cleanups.splice(0).reverse()) {
      await cleanup();
    }
  });

  it('does not archive a surviving thread when the follow-up waited behind the deletion', async () => {
    const trashed = await trashedReplyWorld(cleanups, true);
    const { world } = trashed;
    await seedReply(trashed, 'failed', REPLY);
    const app = await launchApp(world);
    const id = await sendUnsentReply(app);
    const deletion = world.tap.holdRequest('local.threads.deleteForever');

    await deleteInTrash();
    await deletion.reached;
    const flushing = flushSends(app.services);
    await waitFor(() => {
      expect(app.services.sends.followUps.has(id)).toBe(true);
    }, SYNC_TIMEOUT);
    deletion.release();
    await flushing;

    await expectDelivered(trashed, app);
    expect(world.tap.calls('local.threads.action').filter(isArchive)).toEqual([]);
  });

  it('does not archive a surviving thread when a late confirmation waited behind the deletion', async () => {
    const trashed = await trashedReplyWorld(cleanups, true);
    const { world } = trashed;
    await seedReply(trashed, 'failed', REPLY);
    const app = newAppProcess(world.core, world.folder, world.logs, { sendWatchdogMs: 200 });
    await renderApp(app.client, app.services);
    const id = await sendUnsentReply(app);
    const sent = world.tap.holdReply('local.send');
    await flushSends(app.services);
    await sent.reached;
    const deletion = world.tap.holdRequest('local.threads.deleteForever');

    await deleteInTrash();
    await deletion.reached;
    sent.release();
    await waitFor(() => {
      expect(app.services.sends.followUps.has(id)).toBe(true);
    }, SYNC_TIMEOUT);
    deletion.release();

    await expectDelivered(trashed, app);
    expect(world.tap.calls('local.threads.action').filter(isArchive)).toEqual([]);
  });

  it('requeues the resend without the deleted parent when the deadline cuts it off', async () => {
    const trashed = await trashedReplyWorld(cleanups, false);
    const { world, thread } = trashed;
    const entry = await seedReply(trashed, 'failed');
    await world.core.deleteThreadForever(thread.id);
    const time = new RecordingBackgroundTime();
    const app = newAppProcess(world.core, world.folder, world.logs, { time });
    await renderApp(app.client, app.services);
    const id = await sendUnsentReply(app);
    const rejected = world.tap.holdReply('local.send');
    const { background } = app.services.sends;

    const flush = background.flushWithin(60_000);
    await rejected.reached;
    time.expire();
    expect(await flush).toBe('expired');
    background.release();
    rejected.release();
    await waitFor(() => {
      expect(world.logs).toContain(
        `The send ${id} was not handed to the core (background deadline) and is pending again`,
      );
    }, SYNC_TIMEOUT);
    background.resume();
    await flushSends(app.services);

    await expectDelivered(trashed, app);
    expect(sentDrafts(trashed).map(({ inReplyToMessageId }) => inReplyToMessageId)).toEqual([
      entry.draft.inReplyToMessageId,
      null,
    ]);
  });
});
