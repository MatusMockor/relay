import { MAIL_VIEW_LABELS, type MailView } from '@relay/client/mobile';
import type { FolderIconName } from '@relay/ui';

export interface MailViewMeta {
  readonly label: string;
  readonly icon: FolderIconName;
  readonly emptyText: string;
}

export const MAIL_VIEW_META: Readonly<Record<MailView, MailViewMeta>> = {
  inbox: {
    label: MAIL_VIEW_LABELS.inbox,
    icon: 'inbox',
    emptyText: 'V Dôležitých nič nečaká.',
  },
  reminders: {
    label: MAIL_VIEW_LABELS.reminders,
    icon: 'clock',
    emptyText: 'Nič nečaká na pripomenutie.',
  },
  done: { label: MAIL_VIEW_LABELS.done, icon: 'check', emptyText: 'Zatiaľ nič vybavené.' },
  archive: { label: MAIL_VIEW_LABELS.archive, icon: 'file', emptyText: 'Archív je prázdny.' },
  sent: { label: MAIL_VIEW_LABELS.sent, icon: 'send', emptyText: 'Zatiaľ nič odoslané.' },
};
