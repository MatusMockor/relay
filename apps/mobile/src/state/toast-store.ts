import { create } from 'zustand';
import { addToast, findPlain, type ToastAction, type ToastList } from './toast-list';

export interface ToastOptions {
  readonly action?: ToastAction;
  readonly durationMs?: number;
  readonly key?: string;
  readonly pinned?: boolean;
}

const DEFAULT_DURATION_MS = 5_000;

const timers = new Map<number, ReturnType<typeof setTimeout>>();
let sequence = 0;
let later: readonly string[] = [];
let shownLaterId: number | null = null;

export const useToastStore = create<{ readonly toasts: ToastList }>(() => ({ toasts: [] }));

const shownToasts = (): ToastList => useToastStore.getState().toasts;

const setToasts = (toasts: ToastList): void => {
  shownToasts().forEach((shown) => {
    if (toasts.includes(shown)) {
      return;
    }
    clearTimeout(timers.get(shown.id));
    timers.delete(shown.id);
  });
  useToastStore.setState({ toasts });
  if (findPlain(toasts) !== undefined) {
    return;
  }
  showNextLater();
};

const showNextLater = (): void => {
  const [message] = later;
  if (message === undefined) {
    return;
  }
  shownLaterId = showToast(message);
};

const expireToast = (id: number): void => {
  if (id === shownLaterId) {
    later = later.slice(1);
  }
  closeToast(id);
};

export const showToast = (
  message: string,
  { action, durationMs = DEFAULT_DURATION_MS, key, pinned = false }: ToastOptions = {},
): number => {
  sequence += 1;
  const id = sequence;
  timers.set(
    id,
    setTimeout(() => {
      expireToast(id);
    }, durationMs),
  );
  const next = { id, message, action: action ?? null, key: key ?? null, pinned };
  setToasts(addToast(shownToasts(), next));
  return id;
};

export const closeToast = (id: number): void => {
  setToasts(shownToasts().filter((shown) => shown.id !== id));
};

export const closeToastOf = (key: string): void => {
  setToasts(shownToasts().filter((shown) => shown.key !== key));
};

export const showToastLater = (message: string): void => {
  later = [...later, message];
  if (findPlain(shownToasts())?.id === shownLaterId) {
    return;
  }
  showNextLater();
};

export const runToastAction = (id: number): void => {
  const action = shownToasts().find((shown) => shown.id === id)?.action ?? null;
  if (action === null) {
    return;
  }
  closeToast(id);
  action.run();
};

export const resetToasts = (): void => {
  later = [];
  shownLaterId = null;
  setToasts([]);
};
