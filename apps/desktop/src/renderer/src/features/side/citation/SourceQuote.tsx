import type { ChatQuoteSource } from '@relay/shared';
import type { SourceCitation } from './citation';

const describeSource = (source: ChatQuoteSource): string =>
  source.kind === 'mail'
    ? `Mail „${source.subject === '' ? '(bez predmetu)' : source.subject}“, ${source.author}`
    : `Slack ${source.conversation}, ${source.author}`;

export function SourceQuote({ citation }: { readonly citation: SourceCitation }) {
  const origin = describeSource(citation.source);
  return (
    <blockquote className="cite-source" title={origin} aria-label={`Citácia, ${origin}`}>
      <span>{citation.text}</span>
      <small>{origin}</small>
    </blockquote>
  );
}
