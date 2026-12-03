import { ThreadIdSchema } from '@relay/shared/domain';
import { describe, expect, it } from 'vitest';
import {
  pendingMode,
  setupNotifier as setup,
  setupNotifierWith as setupWith,
} from './support/new-mail-notifier-harness';
import { inSplit, thread, upserted } from './support/thread-events';

describe('NewMailNotifier', () => {
  it('logs a failing notification lookup instead of leaking the rejection', async () => {
    const { time, hub, shown, log } = setupWith(() => Promise.reject(new Error('settings locked')));
    hub.publish(upserted(thread('new', '2026-11-15T08:01:00.000Z')));
    await time.advance(0);
    expect(shown).toEqual([]);
    expect(log.sink.messages()).toContain('Failed to show a new mail notification');
  });

  it('does not notify after stop when the mode lookup was still pending', async () => {
    const mode = pendingMode();
    const { time, hub, shown, notifier } = setupWith(mode.lookup);
    hub.publish(upserted(thread('new', '2026-11-15T08:01:00.000Z')));
    await time.advance(0);
    notifier.stop();
    mode.answer('urgent');
    await time.advance(0);
    expect(shown).toEqual([]);
  });

  it('does not show a digest after stop when the flush was still waiting for the mode', async () => {
    let mode: 'digest' | 'pending' = 'digest';
    const pending = pendingMode();
    const { time, hub, shown, notifier } = setupWith(() =>
      mode === 'digest' ? Promise.resolve('digest') : pending.lookup(),
    );
    hub.publish(upserted(thread('a', '2026-11-15T08:01:00.000Z')));
    await time.advance(0);
    mode = 'pending';
    await time.advance(60_000);
    expect(pending.calls()).toBe(1);
    notifier.stop();
    pending.answer('digest');
    await time.advance(0);
    expect(shown).toEqual([]);
  });

  it('notifies only about unread inbox mail that arrived after start in urgent mode', async () => {
    const { time, hub, shown } = setup('urgent');
    hub.publish(upserted(thread('old', '2026-11-14T08:00:00.000Z')));
    hub.publish(upserted(thread('new', '2026-11-15T08:01:00.000Z')));
    hub.publish(upserted(thread('new', '2026-11-15T08:01:00.000Z')));
    hub.publish(upserted(thread('read', '2026-11-15T08:02:00.000Z', false)));
    await time.advance(0);
    expect(shown).toEqual([
      {
        title: 'Jana Nováková',
        body: 'Predmet new',
        threadId: ThreadIdSchema.parse('new'),
      },
    ]);
  });

  it('notifies only about new mail in the main tab in urgent mode', async () => {
    const { time, hub, shown } = setup('urgent');
    hub.publish(upserted(inSplit(thread('newsletter', '2026-11-15T08:01:00.000Z'))));
    hub.publish(upserted(thread('important', '2026-11-15T08:02:00.000Z')));
    await time.advance(0);
    expect(shown.map((notification) => notification.threadId)).toEqual([
      ThreadIdSchema.parse('important'),
    ]);
  });

  it('keeps tracking split threads so they stay quiet after leaving the split', async () => {
    const { time, hub, shown } = setup('urgent');
    const arrived = thread('moved', '2026-11-15T08:01:00.000Z');
    hub.publish(upserted(inSplit(arrived)));
    hub.publish(upserted(arrived));
    await time.advance(0);
    expect(shown).toEqual([]);
  });

  it('stays quiet when notifications are off', async () => {
    const { time, hub, shown } = setup('off');
    hub.publish(upserted(thread('new', '2026-11-15T08:01:00.000Z')));
    await time.advance(120_000);
    expect(shown).toEqual([]);
  });

  it('batches new mail into one digest notification', async () => {
    const { time, hub, shown, notifier } = setup('digest');
    hub.publish(upserted(thread('a', '2026-11-15T08:01:00.000Z')));
    hub.publish(upserted(thread('b', '2026-11-15T08:01:00.000Z')));
    await time.advance(0);
    expect(shown).toEqual([]);
    await time.advance(60_000);
    expect(shown).toEqual([{ title: 'Relay', body: 'Máš 2 nové správy', threadId: null }]);
    notifier.stop();
  });

  it('counts only main tab threads in the digest', async () => {
    const { time, hub, shown, notifier } = setup('digest');
    hub.publish(upserted(thread('a', '2026-11-15T08:01:00.000Z')));
    hub.publish(upserted(inSplit(thread('b', '2026-11-15T08:01:00.000Z'))));
    hub.publish(upserted(inSplit(thread('c', '2026-11-15T08:01:00.000Z'))));
    await time.advance(60_000);
    expect(shown).toEqual([{ title: 'Relay', body: 'Máš 1 novú správu', threadId: null }]);
    notifier.stop();
  });

  it('drops a thread from the pending digest once it moves into a split', async () => {
    const { time, hub, shown, notifier } = setup('digest');
    const moved = thread('a', '2026-11-15T08:01:00.000Z');
    hub.publish(upserted(moved));
    hub.publish(upserted(thread('b', '2026-11-15T08:01:00.000Z')));
    await time.advance(0);
    hub.publish(upserted(inSplit(moved)));
    await time.advance(60_000);
    expect(shown).toEqual([{ title: 'Relay', body: 'Máš 1 novú správu', threadId: null }]);
    notifier.stop();
  });

  it('shows no digest when only split threads arrived', async () => {
    const { time, hub, shown, notifier } = setup('digest');
    hub.publish(upserted(inSplit(thread('a', '2026-11-15T08:01:00.000Z'))));
    await time.advance(120_000);
    expect(shown).toEqual([]);
    notifier.stop();
  });

  it('drops a pending digest when notifications get switched off meanwhile', async () => {
    let mode: 'digest' | 'off' = 'digest';
    const { time, hub, shown, notifier } = setupWith(() => Promise.resolve(mode));
    hub.publish(upserted(thread('a', '2026-11-15T08:01:00.000Z')));
    await time.advance(0);
    mode = 'off';
    await time.advance(60_000);
    expect(shown).toEqual([]);
    notifier.stop();
  });

  it('leaves a thread out of the digest when it moved into a split during the lookup', async () => {
    const mode = pendingMode();
    const { time, hub, shown, notifier } = setupWith(mode.lookup);
    const arrived = thread('a', '2026-11-15T08:01:00.000Z');
    hub.publish(upserted(arrived));
    await time.advance(0);
    hub.publish(upserted(inSplit(arrived)));
    mode.answer('digest');
    await time.advance(0);
    expect(shown).toEqual([]);
    await time.advance(60_000);
    expect(shown).toEqual([]);
    notifier.stop();
  });

  it('counts the latest summary when a thread moves during the digest lookup', async () => {
    let lookup: () => Promise<'digest'> = () => Promise.resolve('digest');
    const { time, hub, shown, notifier } = setupWith(() => lookup());
    const moved = thread('a', '2026-11-15T08:01:00.000Z');
    hub.publish(upserted(moved));
    hub.publish(upserted(thread('b', '2026-11-15T08:01:00.000Z')));
    await time.advance(0);
    const flush = pendingMode();
    lookup = () => flush.lookup().then(() => 'digest' as const);
    await time.advance(60_000);
    hub.publish(upserted(inSplit(moved)));
    flush.answer('digest');
    await time.advance(0);
    expect(shown).toEqual([{ title: 'Relay', body: 'Máš 1 novú správu', threadId: null }]);
    notifier.stop();
  });

  it('names the sender of the latest message in the notification', async () => {
    const { time, hub, shown } = setup('urgent');
    hub.publish(
      upserted({
        ...thread('reply', '2026-11-15T08:01:00.000Z'),
        lastSender: { name: 'Peter Kováč', email: 'peter@example.com' },
      }),
    );
    await time.advance(0);
    expect(shown.map((notification) => notification.title)).toEqual(['Peter Kováč']);
  });

  it('shows each arrival with its own content when both wait for the lookup', async () => {
    const waiting: (() => void)[] = [];
    const { time, hub, shown } = setupWith(
      () =>
        new Promise((resolve) => {
          waiting.push(() => {
            resolve('urgent');
          });
        }),
    );
    const first = thread('thr', '2026-11-15T08:01:00.000Z');
    hub.publish(upserted(first));
    hub.publish(
      upserted({
        ...first,
        subject: 'Re: Predmet thr',
        lastMessageAt: '2026-11-15T08:02:00.000Z',
        lastSender: { name: 'Peter Kováč', email: 'peter@example.com' },
      }),
    );
    await time.advance(0);
    waiting.forEach((release) => {
      release();
    });
    await time.advance(0);
    expect(shown.map(({ title, body }) => [title, body])).toEqual([
      ['Jana Nováková', 'Predmet thr'],
      ['Peter Kováč', 'Re: Predmet thr'],
    ]);
  });
});
