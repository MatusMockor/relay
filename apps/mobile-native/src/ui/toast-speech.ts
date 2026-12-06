import type { ToastAction, ToastEntry } from '@relay/client/mobile';

export const spokenActionOf = ({ about, label }: ToastAction): string => `${about}, ${label}`;

export const spokenToastOf = ({ message, action }: ToastEntry): string =>
  action === null ? message : spokenActionOf(action);
