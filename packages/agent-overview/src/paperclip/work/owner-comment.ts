import { AgentSourceError } from '../../core/agent-source-error';
import { COMMENT_PAGE, type PaperclipWorkReads } from './paperclip-work-reads';
import type { PaperclipComment } from './paperclip-work-schemas';

export type CommentSearch = 'newest' | 'all';

const holds = (comments: readonly PaperclipComment[], requestKey: string): boolean =>
  comments.some(({ clientRequestId }) => clientRequestId === requestKey);

const isAnywhere = async (
  reads: PaperclipWorkReads,
  issueId: string,
  requestKey: string,
  after?: string,
): Promise<boolean> => {
  const page = await reads.oldestComments(issueId, after);
  if (holds(page, requestKey)) {
    return true;
  }
  const last = page.at(-1)?.id;
  if (last === undefined && after !== undefined) {
    await reads.comment(issueId, after);
    return false;
  }
  if (last === undefined || page.length < COMMENT_PAGE) {
    return false;
  }
  if (last === after) {
    throw new AgentSourceError('offline', 'Paperclip nevrátil celú históriu úlohy.');
  }
  return isAnywhere(reads, issueId, requestKey, last);
};

export const hasOwnerComment = async (
  reads: PaperclipWorkReads,
  issueId: string,
  requestKey: string,
  search: CommentSearch,
): Promise<boolean> =>
  search === 'all'
    ? isAnywhere(reads, issueId, requestKey)
    : holds(await reads.comments(issueId), requestKey);
