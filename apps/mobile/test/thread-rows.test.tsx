import { demoIds } from '@relay/client/demo';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useMobileUi } from '../src/state/mobile-ui-store';
import { failingUntil, heldBy, hold, listClient, pagedBy } from './support/list-clients';
import { expectRows, listScroller, rows, rowSubjects, subjectsOf, tap } from './support/mail-list';
import { MemoryIntersectionObserver } from './support/memory-intersection-observer';
import { renderMobile } from './support/render-mobile';

const MORE = 'Načítať ďalšie';
const FAILED = 'Ďalšie konverzácie sa nepodarilo načítať.';
const isNextPage = ({ cursor }: { readonly cursor?: string }) => cursor !== undefined;

describe('thread rows', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    MemoryIntersectionObserver.active.clear();
  });

  it('keeps the rows and retries only the page that failed', async () => {
    const gate = { open: false };
    const { base, calls, client } = listClient((list) =>
      failingUntil(gate, 'Spojenie zlyhalo', isNextPage)(pagedBy(5)(list)),
    );
    const { items } = await base.listThreads({ view: 'inbox' });
    expect(items.length).toBeGreaterThan(10);
    renderMobile({ client });
    await expectRows(items.slice(0, 5));
    tap(MORE);
    await screen.findByText(FAILED);
    expect(rowSubjects()).toEqual(subjectsOf(items.slice(0, 5)));
    gate.open = true;
    tap('Skúsiť znova');
    await expectRows(items.slice(0, 10));
    expect(screen.queryByText(FAILED)).toBeNull();
    expect(calls.flatMap(({ cursor }) => cursor ?? [])).toEqual(['5', '5']);
  });

  it('loads until the last page and then hides the button', async () => {
    const { base, client } = listClient(pagedBy(5));
    const { items } = await base.listThreads({ view: 'inbox' });
    renderMobile({ client });
    for (let end = 5; end < items.length; end += 5) {
      await expectRows(items.slice(0, end));
      tap(MORE);
    }
    await expectRows(items);
    expect(screen.queryByRole('button', { name: MORE })).toBeNull();
  });

  it('never starts the same page twice', async () => {
    vi.stubGlobal('IntersectionObserver', MemoryIntersectionObserver);
    const page = hold();
    const { base, calls, client } = listClient((list) =>
      heldBy(page, isNextPage)(pagedBy(5)(list)),
    );
    const { items } = await base.listThreads({ view: 'inbox' });
    renderMobile({ client });
    await expectRows(items.slice(0, 5));
    const more = screen.getByRole('button', { name: MORE });
    act(() => {
      MemoryIntersectionObserver.reachEnd();
      more.click();
      MemoryIntersectionObserver.reachEnd();
    });
    expect(await screen.findByText('Načítavam ďalšie konverzácie…')).toBeDefined();
    expect(more.hasAttribute('disabled')).toBe(true);
    act(() => {
      MemoryIntersectionObserver.reachEnd();
    });
    page.release();
    await expectRows(items.slice(0, 10));
    expect(calls.flatMap(({ cursor }) => cursor ?? [])).toEqual(['5']);
  });

  it('loads at the end of the list, but leaves a failed page to the button', async () => {
    vi.stubGlobal('IntersectionObserver', MemoryIntersectionObserver);
    const gate = { open: true };
    const { base, calls, client } = listClient((list) =>
      failingUntil(gate, 'Spojenie zlyhalo', isNextPage)(pagedBy(5)(list)),
    );
    const { items } = await base.listThreads({ view: 'inbox' });
    renderMobile({ client });
    await expectRows(items.slice(0, 5));
    expect([...MemoryIntersectionObserver.active].map(({ root }) => root)).toEqual([
      listScroller(),
    ]);
    act(() => {
      MemoryIntersectionObserver.reachEnd(false);
    });
    expect(calls.filter(isNextPage)).toEqual([]);
    act(() => {
      MemoryIntersectionObserver.reachEnd();
    });
    await expectRows(items.slice(0, 10));
    gate.open = false;
    act(() => {
      MemoryIntersectionObserver.reachEnd();
    });
    await screen.findByText(FAILED);
    await act(async () => {
      MemoryIntersectionObserver.reachEnd();
      await Promise.resolve();
    });
    expect(calls.flatMap(({ cursor }) => cursor ?? [])).toEqual(['5', '10']);
    gate.open = true;
    tap('Skúsiť znova');
    await waitFor(() => {
      expect(rows().length).toBeGreaterThan(10);
    });
    expect(calls.flatMap(({ cursor }) => cursor ?? [])).toEqual(['5', '10', '10']);
  });

  it('disconnects the observer when the cursor changes', async () => {
    vi.stubGlobal('IntersectionObserver', MemoryIntersectionObserver);
    const { base, client } = listClient(pagedBy(5));
    const { items } = await base.listThreads({ view: 'inbox' });
    expect(items.length).toBeGreaterThan(10);
    renderMobile({ client });
    await expectRows(items.slice(0, 5));
    const first = [...MemoryIntersectionObserver.active];
    expect(first).toHaveLength(1);
    tap(MORE);
    await expectRows(items.slice(0, 10));
    const second = [...MemoryIntersectionObserver.active];
    expect(second).toHaveLength(1);
    expect(second[0]).not.toBe(first[0]);
  });

  it('disconnects the observer when the list unmounts', async () => {
    vi.stubGlobal('IntersectionObserver', MemoryIntersectionObserver);
    const { base, client } = listClient(pagedBy(5));
    const { items } = await base.listThreads({ view: 'inbox' });
    expect(items.length).toBeGreaterThan(5);
    const { unmount } = renderMobile({ client });
    await expectRows(items.slice(0, 5));
    expect(MemoryIntersectionObserver.active.size).toBe(1);
    unmount();
    expect(MemoryIntersectionObserver.active.size).toBe(0);
  });

  it('does not carry a failed page over to another list', async () => {
    const gate = { open: false };
    const { base, client } = listClient((list) =>
      failingUntil(gate, 'Spojenie zlyhalo', isNextPage)(pagedBy(1)(list)),
    );
    const sent = await base.listThreads({ view: 'sent' });
    expect(sent.items.length).toBeGreaterThan(1);
    renderMobile({ client });
    await waitFor(() => {
      expect(rows()).toHaveLength(1);
    });
    tap(MORE);
    await screen.findByText(FAILED);
    act(() => {
      useMobileUi.getState().selectView('sent');
    });
    await expectRows(sent.items.slice(0, 1));
    expect(screen.queryByText(FAILED)).toBeNull();
    expect(screen.getByRole('button', { name: MORE })).toBeDefined();
  });

  it('never shows the old rows while the new list loads', async () => {
    const page = hold();
    const { base, client } = listClient(heldBy(page, ({ view }) => view === 'sent'));
    const { items } = await base.listThreads({ view: 'inbox' });
    const sent = (await base.listThreads({ view: 'sent' })).items;
    renderMobile({ client });
    await expectRows(items);
    act(() => {
      useMobileUi.getState().selectView('sent');
    });
    expect(rows()).toEqual([]);
    expect(screen.getByText('Načítavam konverzácie…').getAttribute('role')).toBe('status');
    page.release();
    await expectRows(sent);
  });

  it('keeps the position on another tab and starts a new list at the top', async () => {
    const { client } = renderMobile();
    const { items } = await client.listThreads({ view: 'inbox' });
    await expectRows(items);
    const scroller = listScroller();
    scroller.scrollTop = 240;
    fireEvent.click(screen.getByRole('tab', { name: 'Úlohy' }));
    fireEvent.click(screen.getByRole('tab', { name: 'Pošta' }));
    expect(listScroller()).toBe(scroller);
    expect(scroller.scrollTop).toBe(240);
    act(() => {
      useMobileUi.getState().selectScope(demoIds.account('os'));
    });
    await expectRows(
      (await client.listThreads({ view: 'inbox', accountId: demoIds.account('os') })).items,
    );
    expect(listScroller().scrollTop).toBe(0);
    act(() => {
      useMobileUi.getState().selectScope('all');
    });
    await expectRows(items);
    expect(listScroller().scrollTop).toBe(0);
  });

  it('describes an empty folder', async () => {
    const { client } = renderMobile();
    const { items } = await client.listThreads({ view: 'reminders' });
    expect(items.length).toBeGreaterThan(0);
    await act(async () => {
      await Promise.all(
        items.map(({ id }) => client.applyThreadAction(id, { type: 'cancelReminder' })),
      );
      useMobileUi.getState().selectView('reminders');
    });
    expect(await screen.findByText('Nič nečaká na pripomenutie.')).toBeDefined();
  });
});
