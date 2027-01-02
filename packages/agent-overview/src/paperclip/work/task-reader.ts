import type { PaperclipWorkRef } from '@relay/shared/domain';
import type { PaperclipTask } from './paperclip-task';
import { notFound } from './paperclip-work-refusal';
import { COMMENT_PAGE, type PaperclipWorkReads } from './paperclip-work-reads';
import { decisionsOf, type TaskDecisions } from './task-decisions';
import { retryableRunOf } from './task-run';
import type {
  PaperclipApproval,
  PaperclipDocument,
  PaperclipInteraction,
  PaperclipTaskIssue,
  PaperclipTaskLiveRun,
} from './paperclip-work-schemas';

interface Look {
  readonly issue: PaperclipTaskIssue;
  readonly interactions: readonly PaperclipInteraction[];
  readonly approvals: readonly PaperclipApproval[];
  readonly decisions: TaskDecisions;
  readonly liveRuns: readonly PaperclipTaskLiveRun[];
}

interface Known {
  readonly task: PaperclipTask;
  readonly fingerprint: string;
  readonly revisions: string;
  readonly completedAt: number;
}

interface ReadDecisions {
  readonly decisions: TaskDecisions;
  readonly readAt: number;
}

export interface TaskReaderOptions {
  readonly completeMs: number;
  readonly now: () => number;
}

const DECISIONS_MS = 30_000;
const DEFAULT_OPTIONS: TaskReaderOptions = { completeMs: 60_000, now: Date.now };

const revisionsOf = ({ documentSummaries }: PaperclipTaskIssue): string | null =>
  documentSummaries ? JSON.stringify(documentSummaries) : null;

const fingerprintOf = ({ issue, interactions, approvals, decisions, liveRuns }: Look): string =>
  JSON.stringify([issue, interactions, approvals, decisions, liveRuns]);

export class TaskReader {
  private known: Known | null = null;
  private lastDecisions: ReadDecisions | null = null;

  constructor(
    private readonly reads: PaperclipWorkReads,
    private readonly issueId: string,
    private readonly options: TaskReaderOptions = DEFAULT_OPTIONS,
  ) {}

  async read(isFull = false): Promise<PaperclipTask> {
    const look = await this.look(isFull);
    const { known } = this;
    const isSame = !isFull && known?.fingerprint === fingerprintOf(look);
    if (known !== null && isSame && !this.isDue(known)) {
      return known.task;
    }
    const task = await this.complete(look);
    this.known = {
      task,
      fingerprint: fingerprintOf(task),
      revisions: revisionsOf(task.issue) ?? '',
      completedAt: this.options.now(),
    };
    return task;
  }

  private isDue({ completedAt }: Known): boolean {
    return this.options.now() - completedAt >= this.options.completeMs;
  }

  private async look(isFull: boolean): Promise<Look> {
    const { reads, issueId } = this;
    const issueRead = reads.issue(issueId);
    const [issue, interactions, approvals, liveRuns, decisions] = await Promise.all([
      issueRead,
      reads.interactions(issueId),
      reads.approvals(issueId),
      reads.liveRuns(issueId),
      this.decisions(issueRead, isFull),
    ]);
    return { issue, interactions, approvals, liveRuns, decisions };
  }

  private async decisions(
    issueRead: Promise<PaperclipTaskIssue>,
    isFull: boolean,
  ): Promise<TaskDecisions> {
    const { lastDecisions, options } = this;
    const readAt = options.now();
    if (lastDecisions !== null && !isFull && readAt - lastDecisions.readAt < DECISIONS_MS) {
      return lastDecisions.decisions;
    }
    const issue = this.known?.task.issue ?? (await issueRead);
    const decisions = decisionsOf(issue, await this.reads.openDecisions(issue.companyId));
    this.lastDecisions = { decisions, readAt };
    return decisions;
  }

  private async complete(look: Look): Promise<PaperclipTask> {
    const { issue } = look;
    const { reads } = this;
    const [comments, attachments, documents, runs, agents, companyName, myUserId] =
      await Promise.all([
        reads.comments(issue.id),
        reads.attachments(issue.id),
        this.documents(issue),
        reads.runs(issue.id),
        reads.agents(issue.companyId),
        this.companyName(issue.companyId),
        this.known?.task.myUserId ?? reads.myUserId(),
      ]);
    const task = {
      ...look,
      isPaused: false,
      comments,
      hasEarlier: comments.length >= COMMENT_PAGE,
      attachments,
      documents,
      runs,
      agents,
      companyName,
      myUserId,
    };
    const isPaused = retryableRunOf(task) !== null && (await reads.isTreePaused(issue.id));
    return { ...task, isPaused };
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
