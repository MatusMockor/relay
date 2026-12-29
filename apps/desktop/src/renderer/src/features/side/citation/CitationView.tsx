import { type AnswerCitation, type Citation, isFromSource } from './citation';
import { CitationLink } from './CitationLink';
import { SourceQuote } from './SourceQuote';

export interface CitationViewProps {
  readonly citation: Citation;
  readonly onReveal: (citation: AnswerCitation) => void;
}

export function CitationView({ citation, onReveal }: CitationViewProps) {
  if (isFromSource(citation)) {
    return <SourceQuote citation={citation} />;
  }
  return <CitationLink citation={citation} onReveal={onReveal} />;
}
