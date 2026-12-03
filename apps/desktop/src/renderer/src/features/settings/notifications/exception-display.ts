import type { Label, NotificationExceptionTarget, SplitEntry } from '@relay/shared';
import { KIND_LABELS } from './exception-copy';

export interface ExceptionCatalog {
  readonly labels: readonly Label[];
  readonly splits: readonly SplitEntry[];
  readonly accountName: (id: string) => string;
  readonly multiAccount: boolean;
}

export interface ExceptionDisplay {
  readonly name: string;
  readonly subtitle: string;
}

const MISSING = 'Odstránený';

export const labelOptionText = (label: Label, catalog: ExceptionCatalog): string =>
  catalog.multiAccount ? `${label.name} (${catalog.accountName(label.accountId)})` : label.name;

const folderDisplay = (labelId: string, catalog: ExceptionCatalog): ExceptionDisplay => {
  const label = catalog.labels.find((item) => item.id === labelId);
  if (label === undefined) {
    return { name: MISSING, subtitle: KIND_LABELS.folder };
  }
  const account = catalog.multiAccount ? catalog.accountName(label.accountId) : '';
  return {
    name: label.name,
    subtitle: account === '' ? KIND_LABELS.folder : `${KIND_LABELS.folder} - ${account}`,
  };
};

export const exceptionDisplay = (
  target: NotificationExceptionTarget,
  catalog: ExceptionCatalog,
): ExceptionDisplay => {
  if (target.kind === 'folder') {
    return folderDisplay(target.labelId, catalog);
  }
  if (target.kind === 'split') {
    const split = catalog.splits.find((item) => item.id === target.splitId);
    return { name: split?.name ?? MISSING, subtitle: KIND_LABELS.split };
  }
  return { name: target.email, subtitle: KIND_LABELS.sender };
};
