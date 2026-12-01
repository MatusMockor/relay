import { accountHue, atDay, describeWhen, jiraActorOf, listTimeLabel } from '@relay/client';
import { createDemoMailClient, demoIds } from '@relay/client/demo';
import type { ThreadSummary } from '@relay/shared';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { AppProviders } from '../src/composition/AppProviders';
import { ThreadRow } from '../src/mail/ThreadRow';
import { useMobileUi } from '../src/state/mobile-ui-store';
import { expectRows, rows, subjectOf, tap } from './support/mail-list';
import { renderMobile, testDependencies, testQueryClient } from './support/render-mobile';

const NOW = new Date(2026, 10, 30, 18, 56);
const now = () => NOW;

const timeOf = (row: HTMLElement | undefined) => {
  const time = row?.querySelector('time');
  return [time?.textContent, time?.dateTime];
};

const renderRow = async (change: Partial<ThreadSummary>, onOpen = vi.fn()) => {
  const client = createDemoMailClient({ now });
  const [first] = (await client.listThreads({ view: 'inbox' })).items;
  expect(first).toBeDefined();
  const thread = { ...first, ...change } as ThreadSummary;
  render(
    <AppProviders dependencies={testDependencies({ now, client })} queryClient={testQueryClient()}>
      <ThreadRow thread={thread} onOpen={onOpen} />
    </AppProviders>,
  );
  return { row: screen.getByRole('button'), client, onOpen };
};

describe('thread row', () => {
  it('names the sender, subject, time, unread state and account of every inbox row', async () => {
    const client = createDemoMailClient({ now });
    const accounts = new Map((await client.listAccounts()).map((item) => [item.id, item]));
    const { items } = await client.listThreads({ view: 'inbox' });
    renderMobile({ client, now });
    await expectRows(items);
    expect(new Set(items.map(({ unread }) => unread)).size).toBe(2);
    await screen.findByRole('button', { name: 'Účet: Všetky účty' });
    expect(rows().map((row) => row.getAttribute('aria-label'))).toEqual(
      items.map((thread) =>
        [
          ...(thread.unread ? ['Neprečítané'] : []),
          jiraActorOf(thread) ?? thread.participants[0]?.name,
          subjectOf(thread),
          listTimeLabel(thread.lastMessageAt, NOW),
          `účet ${accounts.get(thread.accountId)?.displayName ?? ''}`,
        ].join(', '),
      ),
    );
    rows().forEach((row) => {
      expect(row.querySelectorAll('a, button, input, [tabindex]')).toHaveLength(0);
    });
  });

  it('shows the account square only for all accounts', async () => {
    const { client } = renderMobile();
    const { items } = await client.listThreads({ view: 'inbox' });
    const [account] = await client.listAccounts();
    const own = await client.listThreads({ view: 'inbox', accountId: account?.id });
    await expectRows(items);
    await screen.findByRole('button', { name: 'Účet: Všetky účty' });
    rows().forEach((row) => {
      expect(row.querySelectorAll('.acc-sq')).toHaveLength(1);
    });
    const ownRow = items.findIndex(({ accountId }) => accountId === account?.id);
    expect(
      rows()[ownRow]?.querySelector<HTMLElement>('.acc-sq')?.style.getPropertyValue('--a'),
    ).toBe(accountHue(account?.color ?? ''));
    tap('Účet: Všetky účty');
    tap(account?.displayName ?? '');
    await expectRows(own.items);
    rows().forEach((row) => {
      expect(row.querySelector('.acc-sq')).toBeNull();
      expect(row.getAttribute('aria-label')).not.toContain('účet');
    });
  });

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
    renderMobile({ client, now });
    act(() => {
      useMobileUi.getState().selectView('reminders');
    });
    await expectRows(items);
    expect(rows().map(timeOf)).toEqual(
      reminders.map((at) => [describeWhen(new Date(at), NOW).short, at]),
    );
    rows().forEach((row, index) => {
      const { phrase } = describeWhen(new Date(reminders[index] ?? ''), NOW);
      expect(row.getAttribute('aria-label')).toContain(`, pripomenie sa ${phrase}`);
    });
    const tomorrow = rows().find((row) => timeOf(row)[0] === 'zajtra 8:00');
    expect(tomorrow?.getAttribute('aria-label')).toContain('pripomenie sa zajtra o 8:00');

    for (const view of ['sent', 'inbox'] as const) {
      const other = (await client.listThreads({ view })).items;
      act(() => {
        useMobileUi.getState().selectView(view);
      });
      await expectRows(other);
      expect(rows().map(timeOf)).toEqual(
        other.map(({ lastMessageAt }) => [listTimeLabel(lastMessageAt, NOW), lastMessageAt]),
      );
      rows().forEach((row) => {
        expect(row.getAttribute('aria-label')).not.toContain('pripomenie sa');
      });
    }
  });

  it('keeps the last message time outside mail while mail shows Pripomenuté', async () => {
    useMobileUi.getState().selectView('reminders');
    const lastMessageAt = new Date(2026, 10, 30, 8, 5).toISOString();
    const { row } = await renderRow({
      state: 'reminder',
      remindAt: atDay(NOW, 1, 8).toISOString(),
      lastMessageAt,
    });
    expect(timeOf(row)).toEqual(['8:05', lastMessageAt]);
    expect(row.getAttribute('aria-label')).not.toContain('pripomenie sa');
  });

  it('opens the thread from mail', async () => {
    const { client } = renderMobile();
    const { items } = await client.listThreads({ view: 'inbox' });
    await expectRows(items);
    const second = rows()[1];
    expect(second).toBeDefined();
    fireEvent.click(second ?? document.body);
    expect(useMobileUi.getState().opened).toEqual({ threadId: items[1]?.id, origin: 'mail' });
  });

  it('shows the Jira key once and the Jira actor first', async () => {
    const { row } = await renderRow({
      subject: '[JIRA] (CMS-217) Editor stráca obrázky',
      jiraKey: 'CMS-217',
      jiraActor: 'Peter Novotný',
      participants: [{ name: 'Jira', email: 'jira@firma.sk' }],
      unread: false,
    });
    expect(row.querySelector('.m-row-subject')?.textContent).toBe('CMS-217 Editor stráca obrázky');
    expect(row.querySelector('.m-row-sender')?.textContent).toBe('Peter Novotný');
    expect(row.getAttribute('aria-label')).not.toContain('Neprečítané');
  });

  it.each([
    [[{ name: null, email: 'meno@firma.sk' }], 'meno@firma.sk'],
    [[], 'Neznámy'],
  ])('falls back for a sender without a name: %j', async (participants, sender) => {
    const { row, onOpen } = await renderRow({
      participants,
      subject: '',
      jiraKey: null,
      jiraActor: null,
      lastMessageAt: new Date(2026, 10, 29, 12).toISOString(),
    });
    expect(row.querySelector('.m-row-sender')?.textContent).toBe(sender);
    expect(row.querySelector('.m-row-subject')?.textContent).toBe('(bez predmetu)');
    expect(row.querySelector('time')?.textContent).toBe('včera');
    const snippet = document.getElementById(row.getAttribute('aria-describedby') ?? '');
    expect(snippet?.textContent).toBe(row.querySelector('.m-row-snippet')?.textContent);
    fireEvent.click(row);
    expect(onOpen).toHaveBeenCalledTimes(1);
  });
});
