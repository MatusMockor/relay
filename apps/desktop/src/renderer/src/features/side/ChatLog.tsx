import { type RefObject, useEffect } from 'react';
import { useConversation } from './chat-store';
import { type ChatTurn, isRunning } from './chat-turn';
import { ChatTurnView } from './ChatTurnView';
import { AnswerCitations } from './citation/AnswerCitations';
import type { AnswerCitation } from './citation/citation';
import { clearHighlight } from './citation/reveal-citation';
import { useStickToEnd } from './use-stick-to-end';

export interface ChatLogProps {
  readonly log: RefObject<HTMLDivElement | null>;
  readonly contextKey: string;
  readonly onReveal: (citation: AnswerCitation) => void;
  readonly onRetry: (turn: ChatTurn) => void;
}

export function ChatLog({ log, contextKey, onReveal, onRetry }: ChatLogProps) {
  const { turns } = useConversation(contextKey);
  const busy = isRunning(turns);
  useStickToEnd(log, turns);
  useEffect(() => clearHighlight, []);
  return (
    <>
      <div className="chat-log" ref={log} role="log" aria-label="Rozhovor s AI">
        <div className="chat-day">Dnes</div>
        {turns.length === 0 ? (
          <p className="chat-empty">
            Spýtaj sa na čokoľvek z pošty. AI vidí len to, čo jej dovolíš, a nikdy nič neodošle bez
            tvojho potvrdenia.
          </p>
        ) : null}
        {turns.map((turn) => (
          <ChatTurnView
            key={turn.id}
            turn={turn}
            busy={busy}
            citable
            onReveal={onReveal}
            onRetry={onRetry}
          />
        ))}
      </div>
      <AnswerCitations log={log} contextKey={contextKey} />
    </>
  );
}
