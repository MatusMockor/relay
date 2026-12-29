import { useRef } from 'react';
import { type ChatTurn, isRunning } from '../chat-turn';
import { ChatTurnView } from '../ChatTurnView';
import { useStickToEnd } from '../use-stick-to-end';
import type { AnswerCitation } from './citation';

export interface SideTurnsProps {
  readonly turns: readonly ChatTurn[];
  readonly onReveal: (citation: AnswerCitation) => void;
  readonly onRetry: (turn: ChatTurn) => void;
}

export function SideTurns({ turns, onReveal, onRetry }: SideTurnsProps) {
  const log = useRef<HTMLDivElement>(null);
  const busy = isRunning(turns);
  useStickToEnd(log, turns);
  return (
    <div className="aside-log" ref={log} role="log" aria-label="Rozhovor bokom">
      {turns.map((turn) => (
        <ChatTurnView
          key={turn.id}
          turn={turn}
          busy={busy}
          citable={false}
          onReveal={onReveal}
          onRetry={onRetry}
        />
      ))}
    </div>
  );
}
