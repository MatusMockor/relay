import type { ToastAction } from './toast-list';

export interface ToastOptions {
  readonly action?: ToastAction;
  readonly durationMs?: number | null;
  readonly key?: string;
  readonly pinned?: boolean;
}

export interface ToastSink {
  readonly show: (message: string, options?: ToastOptions) => number;
  readonly close: (id: number) => void;
  readonly closeOf: (key: string) => void;
  readonly showLater: (message: string) => void;
}
