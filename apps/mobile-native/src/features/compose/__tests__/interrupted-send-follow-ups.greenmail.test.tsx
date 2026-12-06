import { screen, waitFor } from '@testing-library/react-native';
import { typeInto } from '../../../../test/support/composer-driver';
import {
  launchApp,
  noRecoveryRows,
  relaunch,
  resumeApp,
  seedEntry,
} from '../../../../test/support/recovery-driver';
import {
  expectQuestionOnlyIn,
  isArchive,
  QUESTION,
  questionThread,
  replyTo,
} from '../../../../test/support/reply-recovery';
import { renderApp } from '../../../../test/support/render-app';
import {
  flushSends,
  journalEntries,
  openReplyTo,
  pressSend,
  queuedEntry,
  waitForMails,
} from '../../../../test/support/send-driver';
import { type Cleanups, type SendWorld, startSendWorld } from '../../../../test/support/send-world';
import { appendToSent, sendThroughCore } from '../../../../test/support/sent-folder';
import { resetComposerSessions } from '../composer-sessions';

jest.setTimeout(90_000);

const RESOLVED = `Mail bol odoslaný: Re: ${QUESTION}`;

describe('finishing the follow-ups of recovered replies against GreenMail', () => {
  const cleanups: Cleanups = [];

  afterEach(async () => {
    resetComposerSessions();
    for (const cleanup of cleanups.splice(0).reverse()) {
      await cleanup();
    }
  });

  const sendReply = async (world: SendWorld): Promise<void> => {
    await renderApp(world.client, world.services);
    await openReplyTo(QUESTION);
    await typeInto('Text', 'Posielam ponuku.');
    await pressSend();
    await queuedEntry(world.services);
  };

  it('archives the replied thread before it removes a recovered send', async () => {
    const world = await startSendWorld(cleanups, [QUESTION]);
    const thread = await questionThread(world);
    if (thread === undefined) {
      return;
    }
    const entry = await seedEntry(world, { state: 'sending', ...replyTo(world, thread.id) });
    await appendToSent(world, entry.messageIdHeader);
    const held = world.tap.holdReply('local.threads.action', isArchive);

    const app = await launchApp(world);
    await held.reached;

    expect(await journalEntries(app.services)).toEqual([
      expect.objectContaining({ id: entry.id, state: 'delivered' }),
    ]);
    held.release();
    await expectQuestionOnlyIn(world, 'archive');
    await waitFor(async () => {
      expect(await journalEntries(app.services)).toEqual([]);
    });

    const later = new Date(Date.now() + 86_400_000).toISOString();
    await world.core.applyThreadAction(thread.id, { type: 'remind', at: later });
    const second = await seedEntry(world, { state: 'sending', ...replyTo(world, thread.id) });
    await appendToSent(world, second.messageIdHeader);
    const next = await relaunch(world, app);

    expect(await screen.findByText(RESOLVED)).toBeTruthy();
    await waitFor(async () => {
      expect(await journalEntries(next.services)).toEqual([]);
    });
    await expectQuestionOnlyIn(world, 'reminders');
  });

  it('finishes the reply follow-ups after a kill between delivery and removal', async () => {
    const world = await startSendWorld(cleanups, [QUESTION]);
    const thread = await questionThread(world);
    if (thread === undefined) {
      return;
    }
    await seedEntry(world, { state: 'delivered', ...replyTo(world, thread.id) });

    const app = await launchApp(world);

    await expectQuestionOnlyIn(world, 'archive');
    await waitFor(async () => {
      expect(await journalEntries(app.services)).toEqual([]);
    });
    expect(world.tap.calls('local.send.lookup')).toEqual([]);
    noRecoveryRows();
  });

  it('keeps the entry until afterDelivery has completed', async () => {
    const world = await startSendWorld(cleanups, [QUESTION]);
    await sendReply(world);
    const held = world.tap.holdReply('local.threads.action', isArchive);

    const flushing = flushSends(world.services);
    await held.reached;

    const entries = await journalEntries(world.services);
    expect(entries.map(({ state, replied }) => [state, replied?.actedAfter])).toEqual([
      ['delivered', false],
    ]);
    held.release();
    await flushing;
    await waitFor(async () => {
      expect(await journalEntries(world.services)).toEqual([]);
    });
    await expectQuestionOnlyIn(world, 'archive');
  });

  it('retries the reply follow-ups of a recovered send after afterDelivery failed', async () => {
    const world = await startSendWorld(cleanups, [QUESTION]);
    const thread = await questionThread(world);
    if (thread === undefined) {
      return;
    }
    const entry = await seedEntry(world, { state: 'sending', ...replyTo(world, thread.id) });
    await sendThroughCore(world, entry);
    world.tap.refuse('local.threads.action', 1, isArchive);

    const app = await launchApp(world);

    expect(await screen.findByText(RESOLVED)).toBeTruthy();
    await waitFor(() => {
      expect(world.tap.calls('local.threads.action')).toHaveLength(1);
    });
    expect(await journalEntries(app.services)).toEqual([
      expect.objectContaining({ id: entry.id, state: 'delivered' }),
    ]);
    await expectQuestionOnlyIn(world, 'inbox');
    noRecoveryRows();
    await resumeApp();
    await expectQuestionOnlyIn(world, 'archive');
    await waitFor(async () => {
      expect(await journalEntries(app.services)).toEqual([]);
    });
    expect(world.tap.calls('local.send.lookup')).toHaveLength(1);
    expect(await waitForMails(world.recipient, 1)).toHaveLength(1);
  });

  it('retries the reply follow-ups of a normal send after afterDelivery failed', async () => {
    const world = await startSendWorld(cleanups, [QUESTION]);
    await sendReply(world);
    world.tap.refuse('local.threads.action', 1, isArchive);

    await flushSends(world.services);

    expect(await screen.findByText('Mail odoslaný')).toBeTruthy();
    expect((await journalEntries(world.services)).map(({ state }) => state)).toEqual(['delivered']);
    noRecoveryRows();
    await resumeApp();
    await expectQuestionOnlyIn(world, 'archive');
    await waitFor(async () => {
      expect(await journalEntries(world.services)).toEqual([]);
    });
  });

  it('recovers a send whose delivered write and archive failed as sent, never as unsent', async () => {
    const world = await startSendWorld(cleanups, [QUESTION]);
    await sendReply(world);
    world.folder.refuseWrite = (text) => text.includes('"state":"delivered"');
    world.tap.refuse('local.threads.action', 1, isArchive);

    await flushSends(world.services);

    expect(await screen.findByText('Mail odoslaný')).toBeTruthy();
    expect((await journalEntries(world.services)).map(({ state }) => state)).toEqual(['sending']);
    expect(world.tap.calls('local.threads.action').filter(isArchive)).toHaveLength(1);
    noRecoveryRows();
    world.folder.refuseWrite = null;
    const next = await relaunch(world, { client: world.client, services: world.services });

    expect(await screen.findByText(RESOLVED)).toBeTruthy();
    noRecoveryRows();
    await expectQuestionOnlyIn(world, 'archive');
    await waitFor(async () => {
      expect(await journalEntries(next.services)).toEqual([]);
    });
    expect(await waitForMails(world.recipient, 1)).toHaveLength(1);
  });
});
