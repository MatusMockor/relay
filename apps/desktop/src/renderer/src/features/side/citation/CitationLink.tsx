import type { AnswerCitation } from './citation';

export interface CitationLinkProps {
  readonly citation: AnswerCitation;
  readonly onReveal: (citation: AnswerCitation) => void;
}

export function CitationLink({ citation, onReveal }: CitationLinkProps) {
  return (
    <button
      type="button"
      className="cite-link"
      title="Ukázať v odpovedi"
      aria-label={`Citácia: ${citation.text}`}
      onClick={() => {
        onReveal(citation);
      }}
    >
      {citation.text}
    </button>
  );
}
