import type { DraftContent } from '@relay/shared';
import { useRef } from 'react';
import { useSubjectWarning } from './subject-warning/use-subject-warning';

type HeldSend =
  | { readonly kind: 'send'; readonly date: Date | null }
  | { readonly kind: 'schedule' };

export interface ComposeSendOptions {
  readonly subject: string;
  readonly validate: () => DraftContent | null;
  readonly openSchedule: (button: HTMLElement) => void;
  readonly closePopup: () => void;
  readonly deliver: (ready: DraftContent, date: Date | null) => void;
}

export interface ComposeSend {
  readonly send: (date: Date | null) => void;
  readonly askSend: () => void;
  readonly askSchedule: (button: HTMLElement | null) => void;
  readonly scheduleFromKeys: () => void;
  readonly warned: boolean;
  readonly sendAnyway: () => void;
  readonly backToSubject: () => void;
  readonly subjectChanged: () => void;
}

const scheduleButton = (): HTMLElement | null => document.getElementById('nm-sched');

export const useComposeSend = ({
  subject,
  validate,
  openSchedule,
  closePopup,
  deliver,
}: ComposeSendOptions): ComposeSend => {
  const warning = useSubjectWarning<HeldSend>();
  const pickAccepted = useRef(false);
  const askSchedule = (button: HTMLElement | null, confirmed = false) => {
    pickAccepted.current = false;
    if (validate() === null || button === null) {
      return;
    }
    if (!confirmed && warning.holds(subject, { kind: 'schedule' })) {
      return;
    }
    pickAccepted.current = confirmed;
    openSchedule(button);
  };
  const send = (date: Date | null, confirmed = false) => {
    const accepted = confirmed || (date !== null && pickAccepted.current);
    pickAccepted.current = false;
    const ready = validate();
    closePopup();
    if (ready === null || (!accepted && warning.holds(subject, { kind: 'send', date }))) {
      return;
    }
    deliver(ready, date);
  };
  return {
    send: (date) => {
      send(date);
    },
    askSend: () => {
      send(null);
    },
    askSchedule: (button) => {
      askSchedule(button);
    },
    scheduleFromKeys: () => {
      askSchedule(scheduleButton());
    },
    warned: warning.held !== null,
    sendAnyway: () => {
      const held = warning.accept();
      if (held === null) {
        return;
      }
      if (held.kind === 'schedule') {
        askSchedule(scheduleButton(), true);
        return;
      }
      send(held.date, true);
    },
    backToSubject: () => {
      warning.dismiss();
      document.getElementById('nm-subj')?.focus();
    },
    subjectChanged: () => {
      pickAccepted.current = false;
      warning.dismiss();
    },
  };
};
