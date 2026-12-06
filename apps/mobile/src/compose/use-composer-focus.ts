import type { ComposerProblem, ComposerSession } from '@relay/client/mobile';
import { isReply } from '@relay/client/mobile';
import { type RefObject, useEffect, useRef } from 'react';
import { revealField } from './reveal-field';
import { useFocusedFieldVisible } from './use-focused-field-visible';

export interface ComposerFields {
  readonly area: RefObject<HTMLDivElement | null>;
  readonly recipients: RefObject<HTMLInputElement | null>;
  readonly subject: RefObject<HTMLInputElement | null>;
  readonly body: RefObject<HTMLTextAreaElement | null>;
}

export const focusField = ({ current }: RefObject<HTMLElement | null>): void => {
  current?.focus({ preventScroll: true });
};

export const useComposerFocus = (
  opened: ComposerSession,
  problem: ComposerProblem | null,
): ComposerFields => {
  const area = useRef<HTMLDivElement>(null);
  const recipients = useRef<HTMLInputElement>(null);
  const subject = useRef<HTMLInputElement>(null);
  const body = useRef<HTMLTextAreaElement>(null);
  useFocusedFieldVisible(area);
  const first = isReply(opened) && opened.content.to.length > 0 ? body : recipients;

  useEffect(() => {
    focusField(first);
    first.current?.setSelectionRange(first.current.value.length, first.current.value.length);
  }, [first]);

  useEffect(() => {
    if (problem === null) {
      return undefined;
    }
    const wrong = problem.field === 'subject' ? subject : recipients;
    focusField(wrong);
    const frame = requestAnimationFrame(() => {
      if (wrong.current === null || area.current === null) {
        return;
      }
      revealField(wrong.current, area.current);
    });
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [problem]);

  return { area, recipients, subject, body };
};
