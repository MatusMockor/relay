import { AgentSourceError } from '../../core/agent-source-error';
import { isMe } from './paperclip-task';
import { COMMENT_PAGE, type PaperclipWorkReads } from './paperclip-work-reads';
import type { PaperclipComment } from './paperclip-work-schemas';
import { withStoredLineBreaks } from './stored-text';

export type CommentSearch = 'newest' | 'all';

type CommentMatch = (comment: PaperclipComment) => boolean;

const isAnywhere = async (
  reads: PaperclipWorkReads,
  issueId: string,
  matches: CommentMatch,
  after?: string,
): Promise<boolean> => {
  const page = await reads.oldestComments(issueId, after);
  if (page.some(matches)) {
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
  return isAnywhere(reads, issueId, matches, last);
};

const hasComment = async (
  reads: PaperclipWorkReads,
  issueId: string,
  matches: CommentMatch,
  search: CommentSearch,
): Promise<boolean> =>
  search === 'all'
    ? isAnywhere(reads, issueId, matches)
    : (await reads.comments(issueId)).some(matches);

export const hasOwnerComment = (
  reads: PaperclipWorkReads,
  issueId: string,
  requestKey: string,
  search: CommentSearch,
): Promise<boolean> =>
  hasComment(reads, issueId, ({ clientRequestId }) => clientRequestId === requestKey, search);

export const hasOwnerNote = async (
  reads: PaperclipWorkReads,
  issueId: string,
  note: string,
  search: CommentSearch,
): Promise<boolean> => {
  const myUserId = await reads.myUserId();
  const body = withStoredLineBreaks(note);
  return hasComment(
    reads,
    issueId,
    (comment) =>
      !comment.clientRequestId &&
      isMe({ myUserId }, comment.authorUserId ?? '') &&
      comment.body === body,
    search,
  );
};
