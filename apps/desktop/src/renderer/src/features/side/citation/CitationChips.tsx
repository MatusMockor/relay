import { Icon } from '@relay/ui';
import { type Citation, citationKey } from './citation';
import { CitationLink } from './CitationLink';

export interface CitationChipsProps {
  readonly citations: readonly Citation[];
  readonly onReveal: (citation: Citation) => void;
  readonly onRemove: (citation: Citation) => void;
}

export function CitationChips({ citations, onReveal, onRemove }: CitationChipsProps) {
  if (citations.length === 0) {
    return null;
  }
  return (
    <ul className="cite-chips" aria-label="Citácie k otázke">
      {citations.map((citation) => (
        <li className="cite-chip" key={citationKey(citation)}>
          <CitationLink citation={citation} onReveal={onReveal} />
          <button
            type="button"
            className="cite-x"
            title="Odstrániť citáciu"
            aria-label={`Odstrániť citáciu: ${citation.text}`}
            onClick={() => {
              onRemove(citation);
            }}
          >
            <Icon name="x" size={12} />
          </button>
        </li>
      ))}
    </ul>
  );
}
