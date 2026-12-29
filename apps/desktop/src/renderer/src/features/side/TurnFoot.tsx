import { cancelTurn } from './chat-store';
import type { ChatTurn } from './chat-turn';

export interface TurnFootProps {
  readonly turn: ChatTurn;
  readonly busy: boolean;
  readonly onRetry: (turn: ChatTurn) => void;
}

export function TurnFoot({ turn, busy, onRetry }: TurnFootProps) {
  if (turn.status === 'done') {
    return <div className="ans-foot">{turn.foot}</div>;
  }
  const running = turn.status === 'running';
  const action = running ? 'Zrušiť' : 'Skúsiť znova';
  return (
    <div className="ans-foot">
      {turn.foot}
      <button
        type="button"
        className="turn-act"
        aria-label={`${action}: ${turn.question}`}
        disabled={!running && busy}
        onClick={() => {
          if (running) {
            cancelTurn(turn.id);
            return;
          }
          onRetry(turn);
        }}
      >
        {action}
      </button>
    </div>
  );
}
