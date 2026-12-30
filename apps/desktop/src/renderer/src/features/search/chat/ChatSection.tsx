import { resultCount } from '@relay/client';
import type { ChatSearchHit } from '@relay/shared';
import type { ReactNode } from 'react';
import { SourceLogo } from '../../connect/SourceLogo';
import type { ChatSearchResults } from './use-chat-search-results';

export const CHAT_SECTION = 'Slack';

export interface ChatSectionProps {
  readonly query: string;
  readonly results: ChatSearchResults;
  readonly renderHit: (hit: ChatSearchHit) => ReactNode;
}

function StoredNote({ query, results }: Omit<ChatSectionProps, 'renderHit'>) {
  if (results.storedStatus === 'error') {
    return (
      <div className="pal-empty" role="alert">
        Uložené správy zo Slacku sa nepodarilo prehľadať. Skús to znova.
      </div>
    );
  }
  if (results.storedStatus === 'ready' && results.stored.length === 0) {
    return <div className="pal-empty">{`V uložených správach nič pre „${query.trim()}“.`}</div>;
  }
  return null;
}

export function ChatSection({ query, results, renderHit }: ChatSectionProps) {
  const { stored, storedStatus } = results;
  if (storedStatus === 'idle') {
    return null;
  }
  const pending = storedStatus === 'pending';
  return (
    <div role="group" aria-label={CHAT_SECTION} aria-busy={pending}>
      <div className="spal-sec">
        <SourceLogo source="slack" size={14} />
        {CHAT_SECTION}
        {pending ? <span className="r">hľadám…</span> : null}
        {storedStatus === 'ready' ? <span className="r">{resultCount(stored.length)}</span> : null}
      </div>
      {stored.map(renderHit)}
      <StoredNote query={query} results={results} />
    </div>
  );
}
