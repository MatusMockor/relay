import { describeError } from '@relay/client';
import { mailSubjectOf } from '@relay/client/mobile';
import { toastStore } from '../state/toast-store';
import { dropUnsent, keepUnsent, useUnsentMails } from '../state/unsent-store';
import { type MobileOutgoingMail, reopenMail } from './outgoing-mail';
import { MAYBE_SENT_TITLE, unsentTitleOf } from './send-texts';

const FAILURE_TOAST_MS = 10_000;

const toastKeyOf = (id: number): string => `unsent-${String(id)}`;

export const openUnsent = (id: number): void => {
  const entry = useUnsentMails.getState().unsent.find((candidate) => candidate.id === id);
  if (entry === undefined) {
    return;
  }
  if (!reopenMail(entry.mail)) {
    toastStore.show('Najprv zatvor rozpísaný mail. Neodoslaný mail zostáva uložený.');
    return;
  }
  dropUnsent(id);
  toastStore.closeOf(toastKeyOf(id));
};

export const restoreUndone = (mail: MobileOutgoingMail): void => {
  if (reopenMail(mail)) {
    return;
  }
  keepUnsent(mail);
  toastStore.show('Mail sa neodoslal a čaká ako Neodoslaný mail');
};

const keepWithCard = (mail: MobileOutgoingMail, message: string): void => {
  const id = keepUnsent(mail);
  toastStore.show(message, {
    durationMs: FAILURE_TOAST_MS,
    key: toastKeyOf(id),
    action: {
      label: 'Otvoriť',
      about: `${unsentTitleOf(mail)}, ${mailSubjectOf(mail)}`,
      run: () => {
        openUnsent(id);
      },
    },
  });
};

export const recoverFailed = (mail: MobileOutgoingMail, error: unknown): void => {
  keepWithCard(mail, `Odoslanie zlyhalo: ${describeError(error)}`);
};

export const recoverUncertain = (mail: MobileOutgoingMail): void => {
  keepWithCard({ ...mail, maybeSent: true }, MAYBE_SENT_TITLE);
};
