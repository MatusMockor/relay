import type { MailView } from '@relay/client/mobile';
import type { MobileTab } from '../state/mobile-ui-store';

const MAIL_TARGETS: Readonly<Record<MailView, string>> = {
  inbox: 'Doručenú poštu',
  reminders: 'Pripomenuté',
  done: 'Hotovo',
  archive: 'Archív',
  sent: 'Odoslané',
};

const TAB_TARGETS: Readonly<Record<Exclude<MobileTab, 'mail'>, string>> = {
  tasks: 'Úlohy',
  search: 'Hľadať',
};

export const backTarget = (origin: MobileTab, view: MailView): string =>
  origin === 'mail' ? MAIL_TARGETS[view] : TAB_TARGETS[origin];
