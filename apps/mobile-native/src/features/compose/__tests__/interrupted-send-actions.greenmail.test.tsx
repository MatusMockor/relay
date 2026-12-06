import type { ThreadSummary } from '@relay/shared';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { typeInto } from '../../../../test/support/composer-driver';
import { earlierJournal, launchApp, relaunch } from '../../../../test/support/recovery-driver';
import {
  cancelThreadReminder,
  expectRemindedAt,
  presetDate,
  openThread as pushThread,
  remindAtThreadPreset,
} from '../../../../test/support/reminder-driver';
import {
  expectQuestionOnlyIn,
  isArchive,
  QUESTION,
  questionThread,
} from '../../../../test/support/reply-recovery';
import {
  flushSends,
  journalEntries,
  openReplyTo,
  pressSend,
  queuedEntry,
} from '../../../../test/support/send-driver';
import {
  type AppProcess,
  type Cleanups,
  type SendWorld,
  startSendWorld,
} from '../../../../test/support/send-world';
import { appendToSent } from '../../../../test/support/sent-folder';
import { swipeRow } from '../../../../test/support/swipe-driver';
import { resetComposerSessions } from '../composer-sessions';
import type { JournaledSend } from '../journaled-send';

jest.setTimeout(120_000);

describe('mail actions that race a reply send against GreenMail', () => {
  const cleanups: Cleanups = [];
  const clock = new Date();
  const now = () => clock;

  afterEach(async () => {
    resetComposerSessions();
    for (const cleanup of cleanups.splice(0).reverse()) {
      await cleanup();
    }
  });

  const remindedQuestion = async (world: SendWorld): Promise<ThreadSummary | undefined> => {
    const thread = await questionThread(world);
    if (thread !== undefined) {
      await world.core.applyThreadAction(thread.id, {
        type: 'remind',
        at: presetDate(clock).toISOString(),
      });
    }
    return thread;
  };

  const replyFromThread = async (app: AppProcess, thread: ThreadSummary) => {
    await pushThread(thread.id, QUESTION);
    await fireEvent.press(await screen.findByRole('button', { name: 'Odpovedať' }));
    await screen.findByRole('header', { name: 'Odpoveď' });
    await typeInto('Text', 'Posielam ponuku.');
    await pressSend();
    return queuedEntry(app.services);
  };

  const remindAgainAtSameTime = async (world: SendWorld, thread: ThreadSummary) => {
    await pushThread(thread.id, QUESTION);
    await cancelThreadReminder();
    await expectRemindedAt(world, thread.id, null);
    await pushThread(thread.id, QUESTION);
    await remindAtThreadPreset(clock);
    await expectRemindedAt(world, thread.id, presetDate(clock));
  };

  const rewrite = async (world: SendWorld, entry: JournaledSend, actedAfter: boolean) => {
    const { owner: _owner, updatedAt: _updatedAt, replied, ...rest } = entry;
    const snapshot = replied === null ? null : { ...replied, actedAfter };
    await earlierJournal(world).write({ ...rest, state: 'sending', replied: snapshot });
  };

  it('keeps a reminder cancelled and set again to the same time across a restart', async () => {
    const world = await startSendWorld(cleanups, [QUESTION]);
    const thread = await remindedQuestion(world);
    if (thread === undefined) {
      return;
    }
    const app = await launchApp(world, now);
    const queued = await replyFromThread(app, thread);
    await remindAgainAtSameTime(world, thread);
    const [entry] = await journalEntries(app.services);
    expect(entry?.replied).toMatchObject({ actedAfter: true });
    if (entry === undefined || queued === undefined) {
      return;
    }
    await rewrite(world, entry, true);
    await appendToSent(world, queued.messageIdHeader, `Re: ${QUESTION}`);

    const second = await relaunch(world, app, now);
    await waitFor(async () => {
      expect(await journalEntries(second.services)).toEqual([]);
    });
    await expectRemindedAt(world, thread.id, presetDate(clock));

    world.tap.refuse('local.threads.get');
    await rewrite(world, entry, true);
    const third = await relaunch(world, second, now);
    await waitFor(async () => {
      expect(await journalEntries(third.services)).toEqual([]);
    });
    world.tap.clear();
    expect(world.tap.calls('local.threads.action').filter(isArchive)).toEqual([]);
    await expectRemindedAt(world, thread.id, presetDate(clock));

    await rewrite(world, entry, false);
    const fourth = await relaunch(world, third, now);
    await expectQuestionOnlyIn(world, 'archive');
    await waitFor(async () => {
      expect(await journalEntries(fourth.services)).toEqual([]);
    });
  });

  it('refuses a mail action when its journal mark cannot be written', async () => {
    const world = await startSendWorld(cleanups, [QUESTION]);
    const thread = await questionThread(world);
    if (thread === undefined) {
      return;
    }
    const app = await launchApp(world, now);
    await openReplyTo(QUESTION);
    await typeInto('Text', 'Posielam ponuku.');
    await pressSend();
    const queued = await queuedEntry(app.services);
    world.folder.makeReadOnly();
    const actions = world.tap.calls('local.threads.action').length;

    await swipeRow(thread.id, { translationX: 300 });

    expect(await screen.findByText('Akciu sa nepodarilo uložiť. Skús to znova.')).toBeTruthy();
    expect(world.tap.calls('local.threads.action')).toHaveLength(actions);
    await expectQuestionOnlyIn(world, 'inbox');
    expect(await journalEntries(app.services)).toEqual([queued]);
  });

  it('tracks an action started during afterDelivery', async () => {
    const world = await startSendWorld(cleanups, [QUESTION]);
    const thread = await questionThread(world);
    if (thread === undefined) {
      return;
    }
    const app = await launchApp(world, now);
    await openReplyTo(QUESTION);
    await typeInto('Text', 'Posielam ponuku.');
    await pressSend();
    await queuedEntry(app.services);
    const held = world.tap.holdReply('local.threads.get');

    const flushing = flushSends(app.services);
    await held.reached;
    await pushThread(thread.id, QUESTION);
    await remindAtThreadPreset(clock);
    await expectRemindedAt(world, thread.id, presetDate(clock));
    const [acted] = await journalEntries(app.services);
    held.release();
    await flushing;

    expect(acted).toMatchObject({ state: 'delivered', replied: { actedAfter: true } });
    await waitFor(async () => {
      expect(await journalEntries(app.services)).toEqual([]);
    });
    expect(world.tap.calls('local.threads.action').filter(isArchive)).toEqual([]);
    await expectQuestionOnlyIn(world, 'reminders');
  });

  it('keeps a thread acted on during afterDelivery after a kill', async () => {
    const world = await startSendWorld(cleanups, [QUESTION]);
    const thread = await remindedQuestion(world);
    if (thread === undefined) {
      return;
    }
    const app = await launchApp(world, now);
    await replyFromThread(app, thread);
    const held = world.tap.holdReply('local.threads.get');

    void app.services.sendQueue.flushAll();
    await held.reached;
    await remindAgainAtSameTime(world, thread);
    const entries = await journalEntries(app.services);
    expect(entries.map(({ state, replied }) => [state, replied?.actedAfter])).toEqual([
      ['delivered', true],
    ]);
    const next = await relaunch(world, app, now);

    await waitFor(async () => {
      expect(await journalEntries(next.services)).toEqual([]);
    });
    expect(world.tap.calls('local.threads.action').filter(isArchive)).toEqual([]);
    await expectRemindedAt(world, thread.id, presetDate(clock));
  });
});
