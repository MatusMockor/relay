import type { PaperclipBoard } from './paperclip-board';
import { ME } from './paperclip-board';
import { type BoardIssue, type BoardReply, fail } from './board-types';

export interface SpokenComment {
  readonly body: string;
  readonly clientRequestId?: string | undefined;
  readonly attachmentIds?: readonly string[] | undefined;
}

export const commentRefusal = (
  board: PaperclipBoard,
  issue: BoardIssue,
  { body, clientRequestId, attachmentIds = [] }: SpokenComment,
): BoardReply | null => {
  const known = board.comments.find(
    (comment) => comment.issueId === issue.id && comment.clientRequestId === clientRequestId,
  );
  if (clientRequestId !== undefined && known !== undefined) {
    return known.body === body
      ? null
      : fail(409, 'Message request ID was already used for different content');
  }
  if (issue.isHeld) {
    return fail(409, 'Task is paused. Resume it before sending a message.');
  }
  const files = attachmentIds.map((id) => board.files.find((file) => file.id === id));
  if (files.some((file) => file?.issueId !== issue.id)) {
    return fail(422, 'Attachment does not belong to this issue');
  }
  return files.some((file) => file?.issueCommentId !== null)
    ? fail(409, 'Attachment is already attached to a comment')
    : null;
};

export const addOwnerComment = (
  board: PaperclipBoard,
  issue: BoardIssue,
  { body, clientRequestId, attachmentIds = [] }: SpokenComment,
) => {
  const known = board.comments.find(
    (comment) =>
      clientRequestId !== undefined &&
      comment.issueId === issue.id &&
      comment.clientRequestId === clientRequestId,
  );
  if (known !== undefined) {
    return known;
  }
  const comment = board.addComment(issue.id, body, {
    authorType: 'user',
    authorAgentId: null,
    authorUserId: ME,
    clientRequestId: clientRequestId ?? null,
  });
  board.files
    .filter(({ id }) => attachmentIds.includes(id))
    .forEach((file) => {
      file.issueCommentId = comment.id;
    });
  board.interactions
    .filter(
      ({ issueId, status, payload }) =>
        issueId === issue.id && status === 'pending' && payload.supersedeOnUserComment === true,
    )
    .forEach((interaction) => {
      interaction.status = 'expired';
    });
  return comment;
};
