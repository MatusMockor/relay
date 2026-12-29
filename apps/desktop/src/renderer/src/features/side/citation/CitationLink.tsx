import type { Citation } from './citation';

export interface CitationLinkProps {
  readonly citation: Citation;
  readonly onReveal: (citation: Citation) => void;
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
