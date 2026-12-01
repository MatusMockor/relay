import type { ThreadSummary } from '@relay/shared';
import { subjectOf } from './thread-subject';

export function ThreadSubject({ thread }: { readonly thread: ThreadSummary }) {
  return (
    <>
      {thread.jiraKey === null ? null : <span className="m-row-key">{thread.jiraKey} </span>}
      {subjectOf(thread)}
    </>
  );
}
