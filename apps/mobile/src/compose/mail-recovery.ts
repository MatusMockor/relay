import { describeError } from '@relay/client';
import { showToast } from '../state/toast-store';
import { dropUnsent, keepUnsent, useUnsentMails } from '../state/unsent-store';
import { type OutgoingMail, reopenMail } from './outgoing-mail';

const FAILURE_TOAST_MS = 10_000;

export const openUnsent = (id: number): void => {
  const entry = useUnsentMails.getState().unsent.find((candidate) => candidate.id === id);
  if (entry === undefined) {
    return;
  }
  if (!reopenMail(entry.mail)) {
    showToast('Najprv zatvor rozpísaný mail. Neodoslaný mail zostáva uložený.');
    return;
  }
  dropUnsent(id);
};

export const restoreUndone = (mail: OutgoingMail): void => {
  if (reopenMail(mail)) {
    return;
  }
  keepUnsent(mail);
  showToast('Mail sa neodoslal a čaká ako Neodoslaný mail');
};

export const recoverFailed = (mail: OutgoingMail, error: unknown): void => {
  const id = keepUnsent(mail);
  showToast(`Odoslanie zlyhalo: ${describeError(error)}`, {
    durationMs: FAILURE_TOAST_MS,
    action: {
      label: 'Otvoriť',
      run: () => {
        openUnsent(id);
      },
    },
  });
};
