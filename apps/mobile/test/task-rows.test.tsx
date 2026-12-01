import { describeError, listTimeLabel } from '@relay/client';
import { buildDemoState, demoIds } from '@relay/client/demo';
import type { TaskPriority, ThreadId } from '@relay/shared';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useMobileUi } from '../src/state/mobile-ui-store';
import { failingUntil, heldBy, hold, pagedBy } from './support/list-clients';
import { subjectOf, tap } from './support/mail-list';
import { renderMobile } from './support/render-mobile';
import { pointerClick } from './support/swipe';
import {
  checkOf,
  EMPTY_TASKS,
  expectTaskRows,
  groupTitles,
  inTaskOrder,
  openTasks,
  panel,
  renderTasks,
  taskClient,
  taskRow,
  taskRows,
  TASKS,
  taskSubjects,
} from './support/tasks';
import { layer } from './support/thread-screen';

const NOW = new Date(2026, 11, 1, 18, 30);
const now = () => NOW;
const ROW = 80;
const VIEW = 200;
const isTasks = ({ view }: { readonly view: string }) => view === 'tasks';

const withPriorities = (count: number, first: TaskPriority, rest: TaskPriority) => {
  const state = buildDemoState(NOW);
  const tasks = state.tasks.map((task, index) => ({
    ...task,
    priority: index < count ? first : rest,
  }));
  return { ...state, tasks };
};

const scroller = (): HTMLElement => {
  const list = panel().querySelector<HTMLElement>('.m-list');
  expect(list).not.toBeNull();
  return list ?? document.body;
};

const stubLayout = (): void => {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
    this: HTMLElement,
  ) {
    if (this.tagName !== 'LI') {
      return new DOMRect(0, 0, 390, VIEW);
    }
    const index = [...scroller().querySelectorAll('li')].indexOf(this as HTMLLIElement);
    return new DOMRect(0, index * ROW - scroller().scrollTop, 390, ROW);
  });
};

describe('task rows', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('shows the subject, sender, time and account with one name for VoiceOver', async () => {
    const { base, thread, items } = await renderTasks({ now });
    const row = taskRow(thread);
    const time = listTimeLabel(thread.lastMessageAt, NOW);
    const account = (await base.listAccounts()).find(({ id }) => id === thread.accountId);
    expect(row.querySelector('.m-row-subject')?.textContent).toBe(subjectOf(thread));
    expect(row.querySelector('.m-row-sender')?.textContent).toBe(thread.jiraActor);
    expect(row.querySelector('time')?.textContent).toBe(time);
    expect(row.classList.contains('unread')).toBe(true);
    const name = `${subjectOf(thread)}, ${thread.jiraActor ?? ''}, ${time}, účet ${account?.displayName ?? ''}`;
    expect(row.getAttribute('aria-label')).toBe(`Neprečítané, ${name}`);
    const read = items.find(({ unread }) => !unread);
    expect(taskRow(read).classList.contains('unread')).toBe(false);
    expect(taskRow(read).getAttribute('aria-label')).not.toContain('Neprečítané');
  });

  it('names completion buttons so that threads with the same subject differ', async () => {
    const state = buildDemoState(NOW);
    const [first, second] = [demoIds.thread('os-chata'), demoIds.thread('fl-dph')];
    [first, second].forEach((id) => {
      const record = state.threads.get(id);
      expect(record).toBeDefined();
      if (record !== undefined) {
        record.summary = { ...record.summary, subject: '' };
      }
    });
    renderMobile({ now, client: taskClient({ now, state }).client });
    openTasks();
    await waitFor(() => {
      expect(taskRows()).toHaveLength(6);
    });
    const names = () =>
      within(panel())
        .getAllByRole('button', { name: /^Dokončiť úlohy: \(bez predmetu\)/ })
        .map((button) => button.getAttribute('aria-label'));
    const timeOf = (id: ThreadId) =>
      listTimeLabel(state.threads.get(id)?.summary.lastMessageAt ?? '', NOW);
    expect(names()).toEqual([
      `Dokončiť úlohy: (bez predmetu), od Mária Hollá, ${timeOf(second)}, účet Freelance`,
      `Dokončiť úlohy: (bez predmetu), od Ondrej Bielik, ${timeOf(first)}, účet Osobný`,
    ]);
    tap('Účet: Všetky účty');
    tap(/^Freelance/);
    await waitFor(() => {
      expect(names()).toEqual([
        `Dokončiť úlohy: (bez predmetu), od Mária Hollá, ${timeOf(second)}`,
      ]);
    });
  });

  it('tells apart threads that differ only in their time', async () => {
    const state = buildDemoState(NOW);
    const ids = [demoIds.thread('os-chata'), demoIds.thread('fl-dph')];
    const source = state.threads.get(demoIds.thread('os-chata'))?.summary;
    expect(source?.subject).toBe('Chata v Terchovej tento víkend');
    ids.forEach((id, index) => {
      const record = state.threads.get(id);
      if (record !== undefined && source !== undefined) {
        const lastMessageAt = new Date(2026, 11, 1, 8 + index).toISOString();
        record.summary = { ...source, id, lastMessageAt };
      }
    });
    renderMobile({ now, client: taskClient({ now, state }).client });
    openTasks();
    const context = 'Dokončiť úlohy: Chata v Terchovej tento víkend, od Ondrej Bielik';
    await waitFor(() => {
      const names = within(panel())
        .getAllByRole('button', { name: /^Dokončiť úlohy: Chata/ })
        .map((button) => button.getAttribute('aria-label'));
      expect(names.sort()).toEqual([
        `${context}, 8:00, účet Osobný`,
        `${context}, 9:00, účet Osobný`,
      ]);
    });
  });

  it('uses two separate native buttons, and neither is a toggle', async () => {
    const { items } = await renderTasks();
    const controls = items.flatMap((thread) => [taskRow(thread), checkOf(thread)]);
    expect(controls).toHaveLength(items.length * 2);
    controls.forEach((control) => {
      expect(control.tagName).toBe('BUTTON');
      expect(control.getAttribute('type')).toBe('button');
      expect(control.querySelector('button, a, input, [role], [tabindex]')).toBeNull();
      expect(control.parentElement?.closest('button')).toBeNull();
      ['role', 'aria-checked', 'aria-pressed'].forEach((name) => {
        expect(control.hasAttribute(name)).toBe(false);
      });
    });
  });

  it('opens a thread from its row without completing it and keeps the list', async () => {
    const { items, thread, updates, types } = await renderTasks();
    const list = scroller();
    const row = taskRow(thread);
    list.scrollTop = 120;
    pointerClick(row);
    expect(useMobileUi.getState().opened).toEqual({ threadId: thread.id, origin: 'tasks' });
    await within(layer()).findByRole('heading');
    tap('Späť na Úlohy');
    expect(scroller()).toBe(list);
    expect(list.scrollTop).toBe(120);
    expect(taskRow(thread)).toBe(row);
    await expectTaskRows(items);
    expect(updates).toEqual([]);
    expect(types()).toEqual(['markRead']);
  });

  it('has the title and the account control only when there are more accounts', async () => {
    const { base, unmount } = await renderTasks();
    const header = panel().querySelector('header') ?? document.body;
    expect(within(header).getByRole('heading', { level: 1 }).textContent).toBe('Moje úlohy');
    expect(within(header).getByRole('button', { name: 'Účet: Všetky účty' })).toBeDefined();
    const [only] = await base.listAccounts();
    unmount();
    renderMobile({
      client: { ...base, listAccounts: () => Promise.resolve(only === undefined ? [] : [only]) },
    });
    openTasks();
    await waitFor(() => {
      expect(taskRows().length).toBeGreaterThan(0);
    });
    expect(within(panel()).queryByRole('button', { name: /^Účet/ })).toBeNull();
    expect(panel().querySelectorAll('li .acc-sq')).toHaveLength(0);
  });

  it.each([
    [1, ['Urgentné, 1 konverzácia', 'Nízka, 5 konverzácií']],
    [2, ['Urgentné, 2 konverzácie', 'Nízka, 4 konverzácie']],
    [5, ['Urgentné, 5 konverzácií', 'Nízka, 1 konverzácia']],
  ])('names the groups with %d urgent threads', async (count, titles) => {
    const state = withPriorities(count, 'urgent', 'low');
    expect(state.tasks).toHaveLength(6);
    await renderTasks({ now, state });
    expect(groupTitles()).toEqual(titles);
    const headings = [...panel().querySelectorAll('.m-group-title')];
    expect(headings.map(({ textContent }) => textContent)).toEqual([
      `Urgentné${String(count)}`,
      `Nízka${String(6 - count)}`,
    ]);
    expect(headings.map((heading) => heading.querySelector('.prio')?.classList[1])).toEqual([
      'prio-urgent',
      'prio-low',
    ]);
    headings.forEach((heading) => {
      expect(heading.querySelectorAll(':scope > :not([aria-hidden="true"])')).toHaveLength(1);
    });
    titles.forEach((name) => {
      expect(within(panel()).getByRole('list', { name })).toBeDefined();
    });
  });

  it('shows the loading state, then an error with a retry', async () => {
    const page = hold();
    const gate = { open: false };
    const { base, client } = taskClient();
    const load = failingUntil(gate, 'Úlohy sa nenačítali', isTasks);
    const listThreads = heldBy(page, isTasks)(load((params) => base.listThreads(params)));
    renderMobile({ client: { ...client, listThreads } });
    openTasks();
    expect(within(panel()).getByRole('status').textContent).toBe('Načítavam konverzácie…');
    page.release();
    expect(await within(panel()).findByText('Úlohy sa nenačítali')).toBeDefined();
    expect(describeError(new Error('Úlohy sa nenačítali'))).toBe('Úlohy sa nenačítali');
    gate.open = true;
    tap('Skúsiť znova');
    await expectTaskRows(inTaskOrder((await base.listThreads(TASKS)).items));
  });

  it('says when the selected account has no tasks', async () => {
    const state = buildDemoState();
    const fl = demoIds.thread('fl-dph');
    const tasks = state.tasks.filter(({ threadId }) => threadId !== fl);
    expect(tasks).toHaveLength(state.tasks.length - 1);
    const { base } = await renderTasks({ state: { ...state, tasks } });
    const account = (await base.listAccounts()).find(({ id }) => id === demoIds.account('fl'));
    tap('Účet: Všetky účty');
    tap(new RegExp(`^${account?.displayName ?? ''}`));
    const status = await within(panel()).findByText(EMPTY_TASKS);
    expect(status.getAttribute('role')).toBe('status');
    expect(groupTitles()).toEqual([]);
  });

  it.each([
    ['touch', 110, 110 + ROW],
    ['touch', 0, 0],
    ['keyboard', 110, 110 + ROW],
  ])('keeps the place after %s when a page adds a row above %d px', async (input, top, after) => {
    stubLayout();
    const { base, client } = taskClient();
    const listed = inTaskOrder((await base.listThreads(TASKS)).items);
    const [urgent, ...others] = listed;
    expect(others.length).toBeGreaterThan(3);
    const served = [...others, ...(urgent === undefined ? [] : [urgent])];
    renderMobile({
      client: {
        ...client,
        listThreads: pagedBy(
          others.length,
          isTasks,
        )(async (params) => {
          if (!isTasks(params)) {
            return base.listThreads(params);
          }
          const offset = Number(params.cursor ?? 0);
          const end = offset + (params.limit ?? 0);
          const nextCursor = end < served.length ? String(end) : null;
          return Promise.resolve({ items: served.slice(offset, end), nextCursor });
        }),
      },
    });
    openTasks();
    await expectTaskRows(others);
    scroller().scrollTop = top;
    const focused = taskRow(others[2]);
    if (input === 'keyboard') {
      focused.focus();
    }
    fireEvent.click(within(panel()).getByRole('button', { name: 'Načítať ďalšie' }), {
      detail: 0,
    });
    await expectTaskRows(listed);
    expect(scroller().scrollTop).toBe(after);
    expect(taskRow(others[2])).toBe(focused);
    expect(document.activeElement === focused).toBe(input === 'keyboard');
    expect(taskSubjects()).toHaveLength(listed.length);
    expect(screen.queryByRole('button', { name: 'Načítať ďalšie' })).toBeNull();
  });
});
