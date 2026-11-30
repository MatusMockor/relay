import type { FolderIconName } from '@relay/ui';
import type { MailView } from '../state/mobile-ui-store';

export interface MailViewMeta {
  readonly label: string;
  readonly icon: FolderIconName;
  readonly emptyText: string;
}

export const MAIL_VIEWS: readonly MailView[] = ['inbox', 'reminders', 'done', 'archive', 'sent'];

export const MAIL_VIEW_META: Readonly<Record<MailView, MailViewMeta>> = {
  inbox: {
    label: 'Doručená pošta',
    icon: 'inbox',
    emptyText: 'V Dôležitých nič nečaká.',
  },
  reminders: {
    label: 'Pripomenuté',
    icon: 'clock',
    emptyText: 'Nič nečaká na pripomenutie.',
  },
  done: { label: 'Hotovo', icon: 'check', emptyText: 'Zatiaľ nič vybavené.' },
  archive: { label: 'Archív', icon: 'file', emptyText: 'Archív je prázdny.' },
  sent: { label: 'Odoslané', icon: 'send', emptyText: 'Zatiaľ nič odoslané.' },
};
