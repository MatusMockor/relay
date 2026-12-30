import type { ThreadId } from '@relay/shared';
import type { KeyboardEvent } from 'react';
import { ChatAnswer } from '../ChatAnswer';
import { answerTextOf, rangeOfSpan, spanOfRange } from './answer-range';
import { scrollToRange } from './reveal-citation';
import { stepOfKey, stepSelection } from './step-selection';

export interface CitableAnswerProps {
  readonly turnId: number;
  readonly text: string;
  readonly references: readonly ThreadId[];
}

const currentSpan = (root: Element) => {
  const selection = document.getSelection();
  if (selection === null || selection.rangeCount === 0 || selection.isCollapsed) {
    return null;
  }
  return spanOfRange(root, selection.getRangeAt(0));
};

const selectByKey = (event: KeyboardEvent<HTMLDivElement>): void => {
  if (event.target !== event.currentTarget || event.metaKey || event.ctrlKey || event.altKey) {
    return;
  }
  if (event.key === 'Tab') {
    event.stopPropagation();
    return;
  }
  const step = stepOfKey(event.key, event.shiftKey);
  const root = answerTextOf(event.currentTarget);
  if (step === null || root === null) {
    return;
  }
  event.preventDefault();
  const span = stepSelection(root.textContent, currentSpan(root), step);
  if (span === null) {
    return;
  }
  const range = rangeOfSpan(root, span);
  const selection = document.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
  scrollToRange(event.currentTarget.closest('.chat-log') ?? event.currentTarget, range);
};

export function CitableAnswer({ turnId, text, references }: CitableAnswerProps) {
  return (
    <div
      className="ans-cite"
      role="group"
      aria-label="Odpoveď AI, text označíš šípkami"
      tabIndex={0}
      data-answer-turn={turnId}
      onKeyDown={selectByKey}
    >
      <ChatAnswer text={text} references={references} failed={false} />
    </div>
  );
}
