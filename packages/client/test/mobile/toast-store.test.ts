import { createToastStore, type ToastAction, type ToastStore } from '@relay/client/mobile';
import { afterEach, describe, expect, it, vi } from 'vitest';

const back = (about: string, run: () => void = () => undefined): { action: ToastAction } => ({
  action: { label: 'Späť', about: `Hotovo, ${about}`, run },
});

const messagesOf = (store: ToastStore): string[] => store.toasts().map(({ message }) => message);

describe('toast store', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('keeps at most three cards with a button but never closes a pinned one', () => {
    const store = createToastStore();
    ['1', '2', '3'].forEach((name) => {
      store.show(name, back(name));
    });
    store.show('Správa');
    expect(messagesOf(store)).toEqual(['1', '2', '3', 'Správa']);
    store.show('Mail 1', { ...back('m1'), pinned: true });
    expect(messagesOf(store)).toEqual(['2', '3', 'Správa', 'Mail 1']);
    store.show('4', back('4'));
    store.show('5', back('5'));
    expect(messagesOf(store)).toEqual(['Správa', 'Mail 1', '4', '5']);
    store.show('Mail 2', { ...back('m2'), pinned: true });
    store.show('Mail 3', { ...back('m3'), pinned: true });
    expect(messagesOf(store)).toEqual(['Správa', 'Mail 1', 'Mail 2', 'Mail 3']);
  });

  it('replaces a card with the same key', () => {
    const store = createToastStore();
    store.show('Prvá', { ...back('A'), key: 'a' });
    store.show('Druhá', { ...back('B'), key: 'b' });
    store.show('Vrátené', { key: 'a' });
    expect(messagesOf(store)).toEqual(['Druhá', 'Vrátené']);
    store.closeOf('b');
    expect(messagesOf(store)).toEqual(['Vrátené']);
  });

  it('closes a card after its duration', () => {
    vi.useFakeTimers();
    const store = createToastStore();
    store.show('Prvá', back('A'));
    store.show('Druhá', { ...back('B'), durationMs: 10_000 });
    vi.advanceTimersByTime(4_999);
    expect(messagesOf(store)).toEqual(['Prvá', 'Druhá']);
    vi.advanceTimersByTime(1);
    expect(messagesOf(store)).toEqual(['Druhá']);
    vi.advanceTimersByTime(5_000);
    expect(messagesOf(store)).toEqual([]);
  });

  it('runs an action once and closes its card', () => {
    const store = createToastStore();
    const run = vi.fn();
    const id = store.show('Hotovo', back('A', run));
    store.show('Správa');
    store.runAction(id);
    store.runAction(id);
    expect(run).toHaveBeenCalledTimes(1);
    expect(messagesOf(store)).toEqual(['Správa']);
  });

  it('never shows a closed delayed message again and moves on to the next one', () => {
    vi.useFakeTimers();
    const store = createToastStore();
    store.showLater('Prvá neskoršia');
    store.showLater('Druhá neskoršia');
    const [first] = store.toasts();
    expect(first?.message).toBe('Prvá neskoršia');
    store.close(first?.id ?? 0);
    expect(messagesOf(store)).toEqual(['Druhá neskoršia']);
    vi.advanceTimersByTime(5_000);
    expect(messagesOf(store)).toEqual([]);
  });

  it('keeps a card without a duration until it is closed', () => {
    vi.useFakeTimers();
    const store = createToastStore();
    const id = store.show('Odosielam mail...', { ...back('m1'), pinned: true, durationMs: null });

    vi.advanceTimersByTime(600_000);
    expect(messagesOf(store)).toEqual(['Odosielam mail...']);
    store.close(id);

    expect(messagesOf(store)).toEqual([]);
  });
});
