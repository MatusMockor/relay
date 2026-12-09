import { atDay, describeWhen, listTimeLabel } from '@relay/client';
import { createDemoMailClient, demoIds } from '@relay/client/demo';
import { rowTimeOf } from '@relay/client/mobile';
import type { ThreadSummary } from '@relay/shared';
import { describe, expect, it } from 'vitest';

const NOW = new Date(2026, 10, 30, 18, 56);
const now = () => NOW;

const shownTime = (thread: ThreadSummary, view: Parameters<typeof rowTimeOf>[1]) => {
  const { text, at } = rowTimeOf(thread, view, NOW);
  return [text, at];
};

const firstInboxThread = async (): Promise<ThreadSummary> => {
  const [first] = (await createDemoMailClient({ now }).listThreads({ view: 'inbox' })).items;
  expect(first).toBeDefined();
  return first as ThreadSummary;
};

describe('row time', () => {
  it('shows the reminder time in Pripomenuté and the last message time elsewhere', async () => {
    const client = createDemoMailClient({ now });
    expect((await client.listThreads({ view: 'reminders' })).items.length).toBeGreaterThan(0);
    const inbox = (await client.listThreads({ view: 'inbox' })).items;
    expect(inbox.length).toBeGreaterThan(3);
    await Promise.all(
      [1, 3, 10].map((days, index) =>
        client.applyThreadAction(inbox[index]?.id ?? demoIds.thread(''), {
          type: 'remind',
          at: atDay(NOW, days, 8).toISOString(),
        }),
      ),
    );
    const { items } = await client.listThreads({ view: 'reminders' });
    const reminders = items.flatMap(({ remindAt }) => remindAt ?? []);
    expect(reminders).toHaveLength(items.length);
    expect(items.map((thread) => shownTime(thread, 'reminders'))).toEqual(
      reminders.map((at) => [describeWhen(new Date(at), NOW).short, at]),
    );
    items.forEach((thread, index) => {
      const { phrase } = describeWhen(new Date(reminders[index] ?? ''), NOW);
      expect(rowTimeOf(thread, 'reminders', NOW).spoken).toContain(`pripomenie sa ${phrase}`);
    });
    const tomorrow = items.find((thread) => shownTime(thread, 'reminders')[0] === 'zajtra 8:00');
    expect(tomorrow).toBeDefined();
    expect(rowTimeOf(tomorrow as ThreadSummary, 'reminders', NOW).spoken).toContain(
      'pripomenie sa zajtra o 8:00',
    );

    for (const view of ['sent', 'inbox'] as const) {
      const other = (await client.listThreads({ view })).items;
      expect(other.map((thread) => shownTime(thread, view))).toEqual(
        other.map(({ lastMessageAt }) => [listTimeLabel(lastMessageAt, NOW), lastMessageAt]),
      );
      other.forEach((thread) => {
        expect(rowTimeOf(thread, view, NOW).spoken).not.toContain('pripomenie sa');
      });
    }
  });

  it('keeps the last message time outside mail while mail shows Pripomenuté', async () => {
    const lastMessageAt = new Date(2026, 10, 30, 8, 5).toISOString();
    const thread: ThreadSummary = {
      ...(await firstInboxThread()),
      state: 'reminder',
      remindAt: atDay(NOW, 1, 8).toISOString(),
      lastMessageAt,
    };

    expect(shownTime(thread, null)).toEqual(['8:05', lastMessageAt]);
    expect(rowTimeOf(thread, null, NOW).spoken).not.toContain('pripomenie sa');
  });
});

describe('list time label', () => {
  it.each([
    [new Date(2026, 10, 30, 8, 5), NOW, '8:05'],
    [new Date(2026, 11, 1, 8), new Date(2026, 11, 1, 18, 30), '8:00'],
    [new Date(2026, 11, 1, 9), new Date(2026, 11, 1, 18, 30), '9:00'],
    [new Date(2026, 10, 29, 12), NOW, 'včera'],
  ])('labels %s at %s as %s', (at, current, label) => {
    expect(listTimeLabel(at.toISOString(), current)).toBe(label);
  });
});
