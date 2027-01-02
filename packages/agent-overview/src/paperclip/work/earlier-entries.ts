import type { AgentWorkPage, PaperclipWorkRef } from '@relay/shared/domain';
import { z } from 'zod';
import { COMMENT_PAGE, type PaperclipWorkReads } from './paperclip-work-reads';
import { toEntries } from './task-entries';

const AnchorSchema = z.guid();

export const readEarlier = async (
  reads: PaperclipWorkReads,
  { companyId, issueId }: PaperclipWorkRef,
  before: string,
): Promise<AgentWorkPage> => {
  if (!AnchorSchema.safeParse(before).success || before === issueId) {
    return { entries: [], hasEarlier: false };
  }
  const anchor = await reads.comment(issueId, before);
  const [issue, comments, documents, attachments, runs, agents, myUserId] = await Promise.all([
    reads.issue(issueId),
    reads.comments(issueId, before),
    reads.documents(issueId),
    reads.attachments(issueId),
    reads.runs(issueId),
    reads.agents(companyId),
    reads.myUserId(),
  ]);
  const hasEarlier = comments.length >= COMMENT_PAGE;
  const entries = toEntries(
    { issue, comments, documents, attachments, runs, liveRuns: [], agents, myUserId, hasEarlier },
    Date.parse(anchor.createdAt),
  );
  return { entries, hasEarlier };
};
