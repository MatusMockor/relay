import type { MailView } from './mail-view';

export const MAIL_VIEW_LABELS: Readonly<Record<MailView, string>> = {
  inbox: 'Doručená pošta',
  reminders: 'Pripomenuté',
  done: 'Hotovo',
  archive: 'Archív',
  sent: 'Odoslané',
  spam: 'Spam',
  trash: 'Kôš',
};
