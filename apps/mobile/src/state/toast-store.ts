import { create } from 'zustand';

export interface ToastAction {
  readonly label: string;
  readonly run: () => void;
}

export interface ToastOptions {
  readonly action?: ToastAction;
  readonly durationMs?: number;
}

export interface ToastEntry {
  readonly id: number;
  readonly message: string;
  readonly action: ToastAction | null;
}

const DEFAULT_DURATION_MS = 5_000;

let sequence = 0;
let timer: ReturnType<typeof setTimeout> | undefined;

export const useToastStore = create<{ readonly toast: ToastEntry | null }>(() => ({
  toast: null,
}));

const closeToast = (): void => {
  clearTimeout(timer);
  useToastStore.setState({ toast: null });
};

export const showToast = (
  message: string,
  { action, durationMs = DEFAULT_DURATION_MS }: ToastOptions = {},
): void => {
  clearTimeout(timer);
  sequence += 1;
  useToastStore.setState({ toast: { id: sequence, message, action: action ?? null } });
  timer = setTimeout(closeToast, durationMs);
};

export const runToastAction = (id: number): void => {
  const { toast } = useToastStore.getState();
  if (toast?.id !== id || toast.action === null) {
    return;
  }
  closeToast();
  toast.action.run();
};

export const resetToasts = closeToast;
