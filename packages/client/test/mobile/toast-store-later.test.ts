import { createToastStore, type ToastStore } from '@relay/client/mobile';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { longBack, messagesOf, undo } from '../support/toast-store-edges';

const showLater = (store: ToastStore, ...messages: readonly string[]): void => {
  messages.forEach((message) => {
    store.showLater(message);
  });
};

describe('later toasts', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('replace a toast without a button at once', () => {
    const store = createToastStore();
    store.show('Prvá');
    showLater(store, 'Neskôr');
    expect(messagesOf(store)).toEqual(['Neskôr']);
  });

  it('appear at once next to a card with a button, in order, each for its full time', () => {
    const store = createToastStore();
    store.show('Prvá', longBack());
    showLater(store, 'Neskôr 1', 'Neskôr 2');
    expect(messagesOf(store)).toEqual(['Prvá', 'Neskôr 1']);
    vi.advanceTimersByTime(3_000);
    showLater(store, 'Neskôr 3');
    store.show('Druhá', longBack());
    vi.advanceTimersByTime(1_999);
    expect(messagesOf(store)).toEqual(['Prvá', 'Neskôr 1', 'Druhá']);
    vi.advanceTimersByTime(1);
    expect(messagesOf(store)).toEqual(['Prvá', 'Druhá', 'Neskôr 2']);
    vi.advanceTimersByTime(5_000);
    expect(messagesOf(store)).toEqual(['Prvá', 'Druhá', 'Neskôr 3']);
    vi.advanceTimersByTime(5_000);
    expect(messagesOf(store)).toEqual(['Prvá', 'Druhá']);
  });

  it.each([
    [
      'another toast',
      (store: ToastStore): void => {
        store.show('Chyba');
      },
    ],
    [
      'the toast of an action',
      (store: ToastStore): void => {
        store.show(
          'Karta',
          longBack(() => {
            store.show('Chyba');
          }),
        );
        undo(store, 'A');
      },
    ],
  ])('start again after %s interrupts them', (_name, interrupt) => {
    const store = createToastStore();
    showLater(store, 'Neskôr 1', 'Neskôr 2');
    vi.advanceTimersByTime(4_900);
    interrupt(store);
    expect(messagesOf(store)).toEqual(['Chyba']);
    vi.advanceTimersByTime(4_999);
    expect(messagesOf(store)).toEqual(['Chyba']);
    vi.advanceTimersByTime(1);
    expect(messagesOf(store)).toEqual(['Neskôr 1']);
    vi.advanceTimersByTime(4_999);
    expect(messagesOf(store)).toEqual(['Neskôr 1']);
    vi.advanceTimersByTime(1);
    expect(messagesOf(store)).toEqual(['Neskôr 2']);
    vi.advanceTimersByTime(5_000);
    expect(messagesOf(store)).toEqual([]);
  });

  it('keep waiting when several toasts interrupt them', () => {
    const store = createToastStore();
    showLater(store, 'Neskôr 1');
    store.show('Chyba 1');
    vi.advanceTimersByTime(3_000);
    store.show('Chyba 2');
    vi.advanceTimersByTime(4_999);
    expect(messagesOf(store)).toEqual(['Chyba 2']);
    vi.advanceTimersByTime(1);
    expect(messagesOf(store)).toEqual(['Neskôr 1']);
  });

  it('appear at once when a card replaces the message that interrupted them', () => {
    const store = createToastStore();
    showLater(store, 'Neskôr');
    store.show('Vrátené', { key: 'vlákno' });
    expect(messagesOf(store)).toEqual(['Vrátené']);
    store.show('Hotovo', { ...longBack(), key: 'vlákno' });
    expect(messagesOf(store)).toEqual(['Hotovo', 'Neskôr']);
    vi.advanceTimersByTime(5_000);
    expect(messagesOf(store)).toEqual(['Hotovo']);
  });

  it('are forgotten on a reset', () => {
    const store = createToastStore();
    showLater(store, 'Neskôr 1', 'Neskôr 2');
    store.reset();
    expect(messagesOf(store)).toEqual([]);
    vi.advanceTimersByTime(10_000);
    expect(messagesOf(store)).toEqual([]);
  });
});
