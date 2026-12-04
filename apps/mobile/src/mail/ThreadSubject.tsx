import { subjectOf } from '@relay/client/mobile';
import type { ThreadSummary } from '@relay/shared';

export function ThreadSubject({ thread }: { readonly thread: ThreadSummary }) {
  return (
    <>
      {thread.jiraKey === null ? null : <span className="m-row-key">{thread.jiraKey} </span>}
      {subjectOf(thread)}
    </>
  );
}
