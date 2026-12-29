import { create } from 'zustand';

export interface ToastEntry {
  readonly id: number;
  readonly message: string;
  readonly undo: boolean;
  readonly detail?: string;
}

interface UndoEntry {
  readonly id: number;
  readonly run: () => void;
  until: number;
}

interface ToastState {
  readonly toast: ToastEntry | null;
  readonly failure: ToastEntry | null;
}

export const FAILURE_TOAST_MS = 15_000;
const PLAIN_TOAST_MS = 3_000;
const UNDO_TOAST_MS = 5_000;

export const useToastStore = create<ToastState>(() => ({ toast: null, failure: null }));

const undoStack: UndoEntry[] = [];
let sequence = 0;
let timer: ReturnType<typeof setTimeout> | undefined;
let failureTimer: ReturnType<typeof setTimeout> | undefined;

export interface ToastOptions {
  readonly undo?: () => void;
  readonly ms?: number | null;
  readonly undoMs?: number;
}

const present = (toast: ToastEntry, ms: number | null): void => {
  useToastStore.setState({ toast });
  clearTimeout(timer);
  if (ms === null) {
    return;
  }
  timer = setTimeout(() => {
    useToastStore.setState({ toast: null });
  }, ms);
};

export const showToast = (message: string, options: ToastOptions = {}): number => {
  sequence += 1;
  const id = sequence;
  const { undo } = options;
  if (undo !== undefined) {
    undoStack.push({ id, run: undo, until: Date.now() + (options.undoMs ?? 60 * 60_000) });
  }
  const { ms = undo === undefined ? PLAIN_TOAST_MS : UNDO_TOAST_MS } = options;
  present({ id, message, undo: undo !== undefined }, ms);
  return id;
};

export const settleToast = (id: number, message: string): void => {
  const { toast } = useToastStore.getState();
  if (toast !== null && toast.id !== id) {
    return;
  }
  present({ id, message, undo: false }, PLAIN_TOAST_MS);
};

export const dismissToast = (id: number): void => {
  useToastStore.setState(({ toast }) => (toast?.id === id ? { toast: null } : {}));
};

export const showFailure = (message: string, detail?: string): void => {
  sequence += 1;
  useToastStore.setState({ failure: { id: sequence, message, undo: false, detail } });
  clearTimeout(failureTimer);
  failureTimer = setTimeout(() => {
    useToastStore.setState({ failure: null });
  }, FAILURE_TOAST_MS);
};

export const closeUndo = (id: number): void => {
  const entry = undoStack.find((item) => item.id === id);
  if (entry !== undefined) {
    entry.until = 0;
  }
  useToastStore.setState(({ toast }) =>
    toast?.id === id ? { toast: { ...toast, undo: false } } : {},
  );
};

export const undoLast = (): void => {
  const entry = undoStack.pop();
  if (entry === undefined) {
    showToast('Nie je čo vrátiť');
    return;
  }
  if (Date.now() > entry.until) {
    showToast('Už sa nedá vrátiť');
    return;
  }
  entry.run();
  showToast('Vrátené');
};

export const dropUndo = (run: () => void): void => {
  const index = undoStack.findIndex((entry) => entry.run === run);
  if (index < 0) {
    return;
  }
  undoStack.splice(index, 1);
};

export const resetToasts = (): void => {
  undoStack.length = 0;
  clearTimeout(timer);
  clearTimeout(failureTimer);
  useToastStore.setState({ toast: null, failure: null });
};
