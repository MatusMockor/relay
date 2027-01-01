import type { PaperclipWorkRef } from '@relay/shared/domain';
import type { PaperclipTask } from './paperclip-task';
import { notFound } from './paperclip-work-refusal';
import { COMMENT_PAGE, type PaperclipWorkReads } from './paperclip-work-reads';
import type {
  PaperclipApproval,
  PaperclipAttachment,
  PaperclipComment,
  PaperclipDocument,
  PaperclipInteraction,
  PaperclipTaskIssue,
  PaperclipTaskLiveRun,
} from './paperclip-work-schemas';

const FULL_READ_EVERY = 5;

interface Pulse {
  readonly issue: PaperclipTaskIssue;
  readonly comments: readonly PaperclipComment[];
  readonly interactions: readonly PaperclipInteraction[];
  readonly approvals: readonly PaperclipApproval[];
  readonly attachments: readonly PaperclipAttachment[];
  readonly liveRuns: readonly PaperclipTaskLiveRun[];
}

interface Known {
  readonly task: PaperclipTask;
  readonly fingerprint: string;
  readonly revisions: string;
}

const revisionsOf = ({ documentSummaries }: PaperclipTaskIssue): string | null =>
  documentSummaries ? JSON.stringify(documentSummaries) : null;

export class TaskReader {
  private known: Known | null = null;
  private readsSinceFull = 0;

  constructor(
    private readonly reads: PaperclipWorkReads,
    private readonly issueId: string,
  ) {}

  async read(isFull = false): Promise<PaperclipTask> {
    const pulse = await this.pulse();
    const fingerprint = JSON.stringify(pulse);
    this.readsSinceFull += 1;
    const isSettled =
      this.known?.fingerprint === fingerprint && this.readsSinceFull < FULL_READ_EVERY;
    if (this.known !== null && isSettled && !isFull) {
      return this.known.task;
    }
    const task = await this.complete(pulse);
    this.readsSinceFull = 0;
    this.known = { task, fingerprint, revisions: revisionsOf(pulse.issue) ?? '' };
    return task;
  }

  private async pulse(): Promise<Pulse> {
    const [issue, comments, interactions, approvals, attachments, liveRuns] = await Promise.all([
      this.reads.issue(this.issueId),
      this.reads.comments(this.issueId),
      this.reads.interactions(this.issueId),
      this.reads.approvals(this.issueId),
      this.reads.attachments(this.issueId),
      this.reads.liveRuns(this.issueId),
    ]);
    return { issue, comments, interactions, approvals, attachments, liveRuns };
  }

  private async complete(pulse: Pulse): Promise<PaperclipTask> {
    const { issue } = pulse;
    const [documents, runs, agents, companyName, myUserId] = await Promise.all([
      this.documents(issue),
      this.reads.runs(issue.id),
      this.reads.agents(issue.companyId),
      this.companyName(issue.companyId),
      this.known?.task.myUserId ?? this.reads.myUserId(),
    ]);
    return {
      ...pulse,
      hasEarlier: pulse.comments.length >= COMMENT_PAGE,
      documents,
      runs,
      agents,
      companyName,
      myUserId,
    };
  }

  private async documents(issue: PaperclipTaskIssue): Promise<readonly PaperclipDocument[]> {
    const revisions = revisionsOf(issue);
    if (this.known !== null && this.known.revisions === revisions) {
      return this.known.task.documents;
    }
    return this.reads.documents(issue.id);
  }

  private async companyName(companyId: string): Promise<string | null> {
    if (this.known !== null) {
      return this.known.task.companyName;
    }
    const companies = await this.reads.companies();
    return companies.find(({ id }) => id === companyId)?.name ?? null;
  }
}

export const readTask = async (
  reads: PaperclipWorkReads,
  { companyId, issueId }: PaperclipWorkRef,
): Promise<PaperclipTask> => {
  const task = await new TaskReader(reads, issueId).read();
  if (task.issue.companyId !== companyId) {
    throw notFound();
  }
  return task;
};
