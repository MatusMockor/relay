import { resultCount } from '@relay/client';
import type { ChatSearchHit } from '@relay/shared';
import type { ReactNode } from 'react';
import { SourceLogo } from '../../connect/SourceLogo';
import { ProblemNote } from '../ProblemNote';
import { SkeletonRow } from '../SkeletonRow';
import type { ChatSearchResults } from './use-chat-search-results';

export const OLDER_CHAT_SECTION = 'Ďalšie správy v Slacku';

export interface OlderChatSectionProps {
  readonly results: ChatSearchResults;
  readonly renderHit: (hit: ChatSearchHit) => ReactNode;
}

export function OlderChatSection({ results, renderHit }: OlderChatSectionProps) {
  const { older, olderAsked, olderPending, problems } = results;
  const answered = olderAsked && !(older.length === 0 && problems.length > 0);
  return (
    <>
      {answered || olderPending ? (
        <div role="group" aria-label={OLDER_CHAT_SECTION} aria-busy={olderPending}>
          <div className="spal-sec">
            {olderPending ? (
              <span className="spal-spin" aria-hidden="true" />
            ) : (
              <SourceLogo source="slack" size={14} />
            )}
            {OLDER_CHAT_SECTION}
            <span className="r">{olderPending ? 'hľadám…' : resultCount(older.length)}</span>
          </div>
          {older.map(renderHit)}
          {olderPending && older.length === 0 ? (
            <>
              <SkeletonRow width="66%" />
              <SkeletonRow width="54%" />
            </>
          ) : null}
        </div>
      ) : null}
      {problems.map((problem) => (
        <ProblemNote key={problem.connectionId} text={problem.text} retry={problem.retry} />
      ))}
    </>
  );
}
