import { createStore, useStore } from 'zustand';
import { addToast, findPlain, type ToastList } from './toast-list';
import type { ToastOptions, ToastSink } from './toast-sink';

export interface ToastStore extends ToastSink {
  readonly useToasts: <T>(select: (list: ToastList) => T) => T;
  readonly toasts: () => ToastList;
  readonly runAction: (id: number) => void;
  readonly reset: () => void;
}

const DEFAULT_DURATION_MS = 5_000;

export const createToastStore = (): ToastStore => {
  const store = createStore<{ readonly toasts: ToastList }>(() => ({ toasts: [] }));
  const timers = new Map<number, ReturnType<typeof setTimeout>>();
  let sequence = 0;
  let later: readonly string[] = [];
  let shownLaterId: number | null = null;

  const toasts = (): ToastList => store.getState().toasts;

  const setToasts = (next: ToastList): void => {
    toasts().forEach((shown) => {
      if (next.includes(shown)) {
        return;
      }
      clearTimeout(timers.get(shown.id));
      timers.delete(shown.id);
    });
    store.setState({ toasts: next });
    if (findPlain(next) !== undefined) {
      return;
    }
    showNextLater();
  };

  const showNextLater = (): void => {
    const [message] = later;
    if (message === undefined) {
      return;
    }
    shownLaterId = show(message);
  };

  const dropShownLater = (id: number): void => {
    if (id !== shownLaterId || !toasts().some((shown) => shown.id === id)) {
      return;
    }
    later = later.slice(1);
    shownLaterId = null;
  };

  const close = (id: number): void => {
    dropShownLater(id);
    setToasts(toasts().filter((shown) => shown.id !== id));
  };

  const show = (
    message: string,
    { action, durationMs = DEFAULT_DURATION_MS, key, pinned = false }: ToastOptions = {},
  ): number => {
    sequence += 1;
    const id = sequence;
    if (durationMs !== null) {
      timers.set(
        id,
        setTimeout(() => {
          close(id);
        }, durationMs),
      );
    }
    const next = { id, message, action: action ?? null, key: key ?? null, pinned };
    setToasts(addToast(toasts(), next));
    return id;
  };

  return {
    show,
    close,
    closeOf: (key) => {
      setToasts(toasts().filter((shown) => shown.key !== key));
    },
    showLater: (message) => {
      later = [...later, message];
      if (findPlain(toasts())?.id === shownLaterId) {
        return;
      }
      showNextLater();
    },
    useToasts: (select) => useStore(store, (state) => select(state.toasts)),
    toasts,
    runAction: (id) => {
      const action = toasts().find((shown) => shown.id === id)?.action ?? null;
      if (action === null) {
        return;
      }
      close(id);
      action.run();
    },
    reset: () => {
      later = [];
      shownLaterId = null;
      setToasts([]);
    },
  };
};
