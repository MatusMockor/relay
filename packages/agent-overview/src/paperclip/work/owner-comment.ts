import type { PaperclipWorkReads } from './paperclip-work-reads';

export const hasOwnerComment = async (
  reads: PaperclipWorkReads,
  issueId: string,
  requestKey: string,
): Promise<boolean> =>
  (await reads.comments(issueId)).some(({ clientRequestId }) => clientRequestId === requestKey);
