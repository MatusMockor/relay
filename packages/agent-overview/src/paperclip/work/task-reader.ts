import type { PaperclipWorkRef } from '@relay/shared/domain';
import type { PaperclipTask } from './paperclip-task';
import { notFound } from './paperclip-work-refusal';
import { COMMENT_PAGE, type PaperclipWorkReads } from './paperclip-work-reads';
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
  readonly liveRuns: readonly PaperclipTaskLiveRun[];
}

interface Known {
  readonly task: PaperclipTask;
  readonly fingerprint: string;
  readonly revisions: string;
  readonly completedAt: number;
}

export interface TaskReaderOptions {
  readonly completeMs: number;
  readonly now: () => number;
}

const DEFAULT_OPTIONS: TaskReaderOptions = { completeMs: 60_000, now: Date.now };

const revisionsOf = ({ documentSummaries }: PaperclipTaskIssue): string | null =>
  documentSummaries ? JSON.stringify(documentSummaries) : null;

const fingerprintOf = ({ issue, interactions, approvals, liveRuns }: Look): string =>
  JSON.stringify([issue, interactions, approvals, liveRuns]);

export class TaskReader {
  private known: Known | null = null;

  constructor(
    private readonly reads: PaperclipWorkReads,
    private readonly issueId: string,
    private readonly options: TaskReaderOptions = DEFAULT_OPTIONS,
  ) {}

  async read(isFull = false): Promise<PaperclipTask> {
    const look = await this.look();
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

  private async look(): Promise<Look> {
    const { reads, issueId } = this;
    const [issue, interactions, approvals, liveRuns] = await Promise.all([
      reads.issue(issueId),
      reads.interactions(issueId),
      reads.approvals(issueId),
      reads.liveRuns(issueId),
    ]);
    return { issue, interactions, approvals, liveRuns };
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
    return {
      ...look,
      comments,
      hasEarlier: comments.length >= COMMENT_PAGE,
      attachments,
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
