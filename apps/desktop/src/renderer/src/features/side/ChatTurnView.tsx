import type { ChatTurn } from './chat-store';
import { ChatAnswer } from './ChatAnswer';
import { ChatSteps } from './ChatSteps';
import { CitableAnswer } from './citation/CitableAnswer';
import { type Citation, citationKey } from './citation/citation';
import { CitationLink } from './citation/CitationLink';

function TurnAnswer({ turn }: { readonly turn: ChatTurn }) {
  if (turn.answer === '') {
    return null;
  }
  if (turn.status === 'done') {
    return <CitableAnswer turnId={turn.id} text={turn.answer} references={turn.references} />;
  }
  return (
    <ChatAnswer text={turn.answer} references={turn.references} failed={turn.status === 'error'} />
  );
}

export interface ChatTurnViewProps {
  readonly turn: ChatTurn;
  readonly onReveal: (citation: Citation) => void;
}

export function ChatTurnView({ turn, onReveal }: ChatTurnViewProps) {
  return (
    <div className="turn">
      {turn.citations.length === 0 ? null : (
        <div className="cite-sent" role="group" aria-label="Citované v otázke">
          {turn.citations.map((citation) => (
            <CitationLink key={citationKey(citation)} citation={citation} onReveal={onReveal} />
          ))}
        </div>
      )}
      <div className="bub">{turn.question}</div>
      <ChatSteps turn={turn} />
      <TurnAnswer turn={turn} />
      {turn.foot === '' ? null : <div className="ans-foot">{turn.foot}</div>}
    </div>
  );
}
