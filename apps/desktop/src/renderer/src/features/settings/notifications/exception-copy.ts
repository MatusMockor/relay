import type { NotificationExceptionMode, NotificationExceptionTarget } from '@relay/shared';

export type ExceptionKind = NotificationExceptionTarget['kind'];

export const EXCEPTION_KINDS: readonly ExceptionKind[] = ['folder', 'split', 'sender'];

export const KIND_LABELS: Readonly<Record<ExceptionKind, string>> = {
  folder: 'Priečinok',
  split: 'Split',
  sender: 'Odosielateľ',
};

export const EXCEPTION_MODES: readonly NotificationExceptionMode[] = ['never', 'digest', 'always'];

export const MODE_LABELS: Readonly<Record<NotificationExceptionMode, string>> = {
  never: 'Nikdy',
  digest: 'Súhrn',
  always: 'Vždy',
};
