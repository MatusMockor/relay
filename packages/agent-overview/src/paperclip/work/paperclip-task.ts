import type { PaperclipWorkRef } from '@relay/shared/domain';
import type {
  PaperclipApproval,
  PaperclipAttachment,
  PaperclipComment,
  PaperclipDocument,
  PaperclipInteraction,
  PaperclipTaskAgent,
  PaperclipTaskIssue,
  PaperclipTaskLiveRun,
  PaperclipTaskRun,
} from './paperclip-work-schemas';
import type { TaskDecisions } from './task-decisions';

const LOCAL_USER = 'local-board';
const CLOSED = new Set(['done', 'cancelled']);

export interface PaperclipTask {
  readonly issue: PaperclipTaskIssue;
  readonly companyName: string | null;
  readonly myUserId: string | null;
  readonly agents: readonly PaperclipTaskAgent[];
  readonly comments: readonly PaperclipComment[];
  readonly hasEarlier: boolean;
  readonly documents: readonly PaperclipDocument[];
  readonly attachments: readonly PaperclipAttachment[];
  readonly interactions: readonly PaperclipInteraction[];
  readonly approvals: readonly PaperclipApproval[];
  readonly decisions: TaskDecisions;
  readonly isPaused: boolean;
  readonly liveRuns: readonly PaperclipTaskLiveRun[];
  readonly runs: readonly PaperclipTaskRun[];
}

export const refOfIssue = ({
  id,
  companyId,
}: {
  readonly id: string;
  readonly companyId: string;
}): PaperclipWorkRef => ({ source: 'paperclip', companyId, issueId: id });

export const isClosed = ({ status }: PaperclipTaskIssue): boolean => CLOSED.has(status);

export const isMe = (task: Pick<PaperclipTask, 'myUserId'>, userId: string): boolean =>
  userId === (task.myUserId ?? LOCAL_USER);

export const agentAuthorOf = (comment: PaperclipComment): string | null =>
  comment.authorAgentId ?? comment.derivedAuthorAgentId ?? null;

export const agentNamed = (task: Pick<PaperclipTask, 'agents'>, agentId: string): string =>
  task.agents.find(({ id }) => id === agentId)?.name ?? 'Agent';
