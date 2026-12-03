import { EmailAddressSchema, type NotificationExceptionTarget } from '@relay/shared';
import type { ExceptionKind } from './exception-copy';
import type { ExceptionCatalog } from './exception-display';

export const exceptionTargetOf = (
  kind: ExceptionKind,
  value: string,
  catalog: ExceptionCatalog,
): NotificationExceptionTarget | null => {
  if (kind === 'folder') {
    const label = catalog.labels.find((item) => item.id === value);
    return label === undefined ? null : { kind, labelId: label.id };
  }
  if (kind === 'split') {
    const split = catalog.splits.find((item) => item.id === value);
    return split === undefined ? null : { kind, splitId: split.id };
  }
  const email = EmailAddressSchema.safeParse(value.trim().toLowerCase());
  return email.success ? { kind, email: email.data } : null;
};

export const INVALID_TARGET_TEXT: Readonly<Record<ExceptionKind, string>> = {
  folder: 'Vyber priečinok, pre ktorý výnimka platí',
  split: 'Vyber split, pre ktorý výnimka platí',
  sender: 'Zadaj platný e-mail odosielateľa, napríklad alerts@sentry.io',
};
