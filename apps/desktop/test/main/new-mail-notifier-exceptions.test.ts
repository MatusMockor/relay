import {
  LabelIdSchema,
  type NotificationException,
  SplitIdSchema,
  ThreadIdSchema,
  type ThreadSummary,
} from '@relay/shared/domain';
import { describe, expect, it } from 'vitest';
import { setupNotifier as setup } from './support/new-mail-notifier-harness';
import { inSplit, thread, upserted } from './support/thread-events';

describe('NewMailNotifier with notification exceptions', () => {
  const sentry = LabelIdSchema.parse('lbl_sentry');
  const newsletters = SplitIdSchema.parse('split_newsletters');
  const muteSentry: NotificationException = {
    id: 'folder:lbl_sentry',
    target: { kind: 'folder', labelId: sentry },
    mode: 'never',
  };
  const alwaysNewsletters: NotificationException = {
    id: 'split:split_newsletters',
    target: { kind: 'split', splitId: newsletters },
    mode: 'always',
  };
  const labelled = (summary: ThreadSummary): ThreadSummary => ({
    ...summary,
    labelIds: [sentry],
  });

  it('keeps a muted folder quiet in urgent mode', async () => {
    const { time, hub, shown } = setup('urgent', [muteSentry]);
    hub.publish(upserted(labelled(thread('alert', '2026-11-15T08:01:00.000Z'))));
    hub.publish(upserted(thread('person', '2026-11-15T08:02:00.000Z')));
    await time.advance(0);
    expect(shown.map((notification) => notification.threadId)).toEqual([
      ThreadIdSchema.parse('person'),
    ]);
  });

  it('notifies about a split marked always even when notifications are off', async () => {
    const { time, hub, shown } = setup('off', [alwaysNewsletters]);
    hub.publish(upserted(inSplit(thread('newsletter', '2026-11-15T08:01:00.000Z'))));
    hub.publish(upserted(thread('main', '2026-11-15T08:02:00.000Z')));
    await time.advance(0);
    expect(shown.map((notification) => notification.threadId)).toEqual([
      ThreadIdSchema.parse('newsletter'),
    ]);
  });

  it('collects a sender marked digest into the digest while urgent mode notifies the rest', async () => {
    const digestJana: NotificationException = {
      id: 'sender:jana@example.com',
      target: { kind: 'sender', email: 'Jana@Example.com' },
      mode: 'digest',
    };
    const { time, hub, shown, notifier } = setup('urgent', [digestJana]);
    hub.publish(upserted(thread('jana', '2026-11-15T08:01:00.000Z')));
    hub.publish(
      upserted({
        ...thread('peter', '2026-11-15T08:01:00.000Z'),
        participants: [{ name: 'Peter', email: 'peter@example.com' }],
      }),
    );
    await time.advance(0);
    expect(shown.map((notification) => notification.title)).toEqual(['Peter']);
    await time.advance(60_000);
    expect(shown.at(-1)).toEqual({ title: 'Relay', body: 'Máš 1 novú správu', threadId: null });
    notifier.stop();
  });

  it('lets never win over always when both match', async () => {
    const { time, hub, shown } = setup('urgent', [alwaysNewsletters, muteSentry]);
    hub.publish(upserted(labelled(inSplit(thread('both', '2026-11-15T08:01:00.000Z')))));
    await time.advance(120_000);
    expect(shown).toEqual([]);
  });

  it('drops a pending digest thread that got muted before the flush', async () => {
    const exceptions: NotificationException[] = [];
    const { time, hub, shown, notifier } = setup('digest', exceptions);
    hub.publish(upserted(thread('a', '2026-11-15T08:01:00.000Z')));
    hub.publish(upserted(labelled(thread('b', '2026-11-15T08:01:00.000Z'))));
    await time.advance(0);
    exceptions.push(muteSentry);
    await time.advance(60_000);
    expect(shown).toEqual([{ title: 'Relay', body: 'Máš 1 novú správu', threadId: null }]);
    notifier.stop();
  });

  it('ignores exceptions for threads outside the inbox', async () => {
    const { time, hub, shown } = setup('off', [alwaysNewsletters]);
    hub.publish(
      upserted({ ...inSplit(thread('done', '2026-11-15T08:01:00.000Z')), state: 'done' }),
    );
    await time.advance(0);
    expect(shown).toEqual([]);
  });
});
