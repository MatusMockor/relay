import { ChatAnswer } from './ChatAnswer';
import { ChatSteps } from './ChatSteps';
import { CitableAnswer } from './citation/CitableAnswer';
import { type AnswerCitation, citationKey } from './citation/citation';
import { CitationView } from './citation/CitationView';
import { TurnFoot, type TurnFootProps } from './TurnFoot';

export interface ChatTurnViewProps extends TurnFootProps {
  readonly citable: boolean;
  readonly onReveal: (citation: AnswerCitation) => void;
}

function TurnAnswer({ turn, citable }: Pick<ChatTurnViewProps, 'turn' | 'citable'>) {
  if (turn.answer === '') {
    return null;
  }
  if (citable && turn.status === 'done') {
    return <CitableAnswer turnId={turn.id} text={turn.answer} references={turn.references} />;
  }
  return (
    <ChatAnswer text={turn.answer} references={turn.references} failed={turn.status === 'error'} />
  );
}

function SentCitations({ turn, onReveal }: Pick<ChatTurnViewProps, 'turn' | 'onReveal'>) {
  if (turn.citations.length === 0) {
    return null;
  }
  return (
    <div className="cite-sent" role="group" aria-label="Citované v otázke">
      {turn.citations.map((citation) => (
        <CitationView key={citationKey(citation)} citation={citation} onReveal={onReveal} />
      ))}
    </div>
  );
}

export function ChatTurnView({ turn, busy, citable, onReveal, onRetry }: ChatTurnViewProps) {
  return (
    <div className="turn" role="group" aria-label={`Otázka: ${turn.question}`}>
      <SentCitations turn={turn} onReveal={onReveal} />
      <div className="bub">{turn.question}</div>
      <ChatSteps turn={turn} />
      <TurnAnswer turn={turn} citable={citable} />
      <TurnFoot turn={turn} busy={busy} onRetry={onRetry} />
    </div>
  );
}
