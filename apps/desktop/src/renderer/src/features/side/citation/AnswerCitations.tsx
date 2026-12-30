import { CHAT_QUOTE_LIMIT } from '@relay/shared';
import type { RefObject } from 'react';
import { addCitation, openAside, useConversation } from '../chat-store';
import { answerElement } from './answer-range';
import { CitationToolbar } from './CitationToolbar';
import { SIDE_QUESTION_INPUT } from './SideQuestion';
import { useAnswerSelection } from './use-answer-selection';

export interface AnswerCitationsProps {
  readonly log: RefObject<HTMLElement | null>;
  readonly contextKey: string;
}

export function AnswerCitations({ log, contextKey }: AnswerCitationsProps) {
  const { selected, dismiss } = useAnswerSelection(log);
  const full = useConversation(contextKey).citations.length >= CHAT_QUOTE_LIMIT;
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
          addCitation(contextKey, citation);
          close();
        }
      }}
      onAside={() => {
        openAside(contextKey, citation);
        dismiss();
        setTimeout(() => document.getElementById(SIDE_QUESTION_INPUT)?.focus(), 0);
      }}
    />
  );
}
