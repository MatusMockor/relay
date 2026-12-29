import { CHAT_QUOTE_LIMIT } from '@relay/shared';
import type { RefObject } from 'react';
import { addCitation, useChat } from '../chat-store';
import { answerElement } from './answer-range';
import { CitationToolbar } from './CitationToolbar';
import { openSideQuestion, SIDE_QUESTION_INPUT } from './side-question-store';
import { useAnswerSelection } from './use-answer-selection';

export function AnswerCitations({ log }: { readonly log: RefObject<HTMLElement | null> }) {
  const { selected, dismiss } = useAnswerSelection(log);
  const full = useChat((state) => state.citations.length >= CHAT_QUOTE_LIMIT);
  if (selected === null || selected.position === null) {
    return null;
  }
  const { citation, position } = selected;
  const close = () => {
    if (document.activeElement?.closest('.cite-bar') && log.current !== null) {
      answerElement(log.current, citation.turnId)?.focus({ preventScroll: true });
    }
    dismiss();
  };
  return (
    <CitationToolbar
      position={position}
      full={full}
      onDismiss={close}
      onCite={() => {
        if (!full) {
          addCitation(citation);
          close();
        }
      }}
      onAside={() => {
        openSideQuestion(citation);
        dismiss();
        setTimeout(() => document.getElementById(SIDE_QUESTION_INPUT)?.focus(), 0);
      }}
    />
  );
}
