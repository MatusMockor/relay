import { createToastStore } from '@relay/client/mobile';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { back, messagesOf, undo } from '../support/toast-store-edges';

describe('toast store edges', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('keeps cards with a button in order, the newest last, each with its own time', () => {
    vi.useFakeTimers();
    const store = createToastStore();
    store.show('Prvá', back('A'));
    vi.advanceTimersByTime(2_000);
    store.show('Druhá', { ...back('B'), durationMs: 10_000 });
    vi.advanceTimersByTime(1_000);
    store.show('Správa');
    expect(messagesOf(store)).toEqual(['Prvá', 'Druhá', 'Správa']);
    vi.advanceTimersByTime(1_999);
    expect(messagesOf(store)).toEqual(['Prvá', 'Druhá', 'Správa']);
    vi.advanceTimersByTime(1);
    expect(messagesOf(store)).toEqual(['Druhá', 'Správa']);
    vi.advanceTimersByTime(3_000);
    expect(messagesOf(store)).toEqual(['Druhá']);
    vi.advanceTimersByTime(3_999);
    expect(messagesOf(store)).toEqual(['Druhá']);
    vi.advanceTimersByTime(1);
    expect(messagesOf(store)).toEqual([]);
  });

  it('runs only the action that was tapped, in any order', () => {
    const store = createToastStore();
    const runs: string[] = [];
    ['A', 'B', 'C'].forEach((about) => {
      store.show(
        about,
        back(about, () => {
          runs.push(about);
        }),
      );
    });
    undo(store, 'B');
    undo(store, 'A');
    expect(runs).toEqual(['B', 'A']);
    expect(messagesOf(store)).toEqual(['C']);
  });

  it('never runs the action of a replaced or closed toast', () => {
    const store = createToastStore();
    const oldRun = vi.fn();
    const id = store.show('Prvá', { ...back('A', oldRun), key: 'vlákno' });
    expect(id).toBeGreaterThan(0);
    store.show('Druhá', { ...back('B'), key: 'vlákno' });
    store.runAction(id);
    store.runAction(id);
    store.close(id);
    expect(oldRun).not.toHaveBeenCalled();
    expect(messagesOf(store)).toEqual(['Druhá']);
  });

  it('replaces only the card with the same key, also without a button', () => {
    const store = createToastStore();
    store.show('Prvá', { ...back('A'), key: 'a' });
    store.show('Druhá', { ...back('B'), key: 'b' });
    store.show('Mail', back('C'));
    store.show('Vrátené', { key: 'a' });
    expect(messagesOf(store)).toEqual(['Druhá', 'Mail', 'Vrátené']);
    store.show('Hotovo', { ...back('A'), key: 'a' });
    expect(messagesOf(store)).toEqual(['Druhá', 'Mail', 'Hotovo']);
    store.closeOf('b');
    expect(messagesOf(store)).toEqual(['Mail', 'Hotovo']);
  });

  it('lets pinned cards go past four and keeps one more card with a button', () => {
    const store = createToastStore();
    const pinned = { pinned: true } as const;
    ['1', '2', '3'].forEach((name) => {
      store.show(name, back(name));
    });
    store.show('Správa');
    store.show('Mail 1', { ...back('m1'), ...pinned });
    store.show('4', back('4'));
    store.show('5', back('5'));
    expect(messagesOf(store)).toEqual(['Správa', 'Mail 1', '4', '5']);
    ['Mail 2', 'Mail 3', 'Mail 4'].forEach((name) => {
      store.show(name, { ...back(name), ...pinned });
    });
    expect(messagesOf(store)).toEqual(['Správa', 'Mail 1', 'Mail 2', 'Mail 3', 'Mail 4']);
    store.show('6', back('6'));
    store.show('7', back('7'));
    expect(messagesOf(store)).toEqual(['Správa', 'Mail 1', 'Mail 2', 'Mail 3', 'Mail 4', '7']);
  });

  it('closes after five seconds and restarts the time for a new toast without a button', () => {
    vi.useFakeTimers();
    const store = createToastStore();
    store.show('Prvá');
    vi.advanceTimersByTime(4_000);
    store.show('Druhá');
    expect(messagesOf(store)).toEqual(['Druhá']);
    vi.advanceTimersByTime(4_999);
    expect(messagesOf(store)).toEqual(['Druhá']);
    vi.advanceTimersByTime(1);
    expect(messagesOf(store)).toEqual([]);
  });

  it('forgets everything on a reset, and an old time closes nothing', () => {
    vi.useFakeTimers();
    const store = createToastStore();
    const run = vi.fn();
    const id = store.show('Prvá', { ...back('A', run), pinned: true });
    vi.advanceTimersByTime(3_000);
    store.reset();
    expect(vi.getTimerCount()).toBe(0);
    store.show('Druhá', back('B'));
    store.runAction(id);
    vi.advanceTimersByTime(4_999);
    expect(run).not.toHaveBeenCalled();
    expect(messagesOf(store)).toEqual(['Druhá']);
    vi.advanceTimersByTime(1);
    expect(messagesOf(store)).toEqual([]);
  });

  it('keeps a pinned card without a button when another plain message arrives', () => {
    const store = createToastStore();
    store.show('Mažem A', { key: 'a', pinned: true, durationMs: null });
    store.show('Mažem B', { key: 'b', pinned: true, durationMs: null });
    store.show('Správa');
    store.show('Iná správa');
    expect(messagesOf(store)).toEqual(['Mažem A', 'Mažem B', 'Iná správa']);
    store.show('Vymazané A', { key: 'a' });
    expect(messagesOf(store)).toEqual(['Mažem B', 'Vymazané A']);
  });

  it('shows a queued message while only a pinned card without a button is on screen', () => {
    vi.useFakeTimers();
    const store = createToastStore();
    store.show('Mažem A', { key: 'a', pinned: true, durationMs: null });
    store.showLater('Prvá čakajúca');
    store.showLater('Druhá čakajúca');
    expect(messagesOf(store)).toEqual(['Mažem A', 'Prvá čakajúca']);
    vi.advanceTimersByTime(5_000);
    expect(messagesOf(store)).toEqual(['Mažem A', 'Druhá čakajúca']);
  });
});
