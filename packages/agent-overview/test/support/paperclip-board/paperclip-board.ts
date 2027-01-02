import { createHash, randomUUID } from 'node:crypto';
import type {
  BoardAgent,
  BoardApproval,
  BoardComment,
  BoardDecision,
  BoardDocument,
  BoardFile,
  BoardHold,
  BoardInteraction,
  BoardIssue,
  BoardRun,
  BoardWake,
} from './board-types';

export const ME = 'local-board';
export const BOARD_COMPANY_ID = '11111111-1111-4111-8111-111111111111';
export const ROBIN_ID = '22222222-2222-4222-8222-222222222222';
export const ALEX_ID = '33333333-3333-4333-8333-333333333333';

const FIRST_MOMENT = Date.parse('2026-01-02T06:00:00.000Z');
const CLOSED = new Set(['done', 'cancelled']);

export class PaperclipBoard {
  agents: BoardAgent[] = [
    { id: ROBIN_ID, name: 'Robin', status: 'idle' },
    { id: ALEX_ID, name: 'Alex', status: 'idle' },
  ];
  readonly issues: BoardIssue[] = [];
  readonly comments: BoardComment[] = [];
  readonly documents: BoardDocument[] = [];
  readonly files: BoardFile[] = [];
  readonly interactions: BoardInteraction[] = [];
  readonly approvals: BoardApproval[] = [];
  readonly decisions: BoardDecision[] = [];
  readonly pausedTrees = new Set<string>();
  readonly runs: BoardRun[] = [];
  readonly wakes: BoardWake[] = [];
  repeatsAnchor = true;
  skipsWakes: string | null = null;
  readonly searchedTooOften = new Set<string>();
  private ticks = 0;

  now(): string {
    this.ticks += 1;
    return new Date(FIRST_MOMENT + this.ticks * 60_000).toISOString();
  }

  addIssue(patch: Partial<BoardIssue> = {}): BoardIssue {
    const at = this.now();
    const issue: BoardIssue = {
      id: randomUUID(),
      companyId: BOARD_COMPANY_ID,
      identifier: `ACM-${String(this.issues.length + 1)}`,
      title: 'Pripraviť prehľad dodávateľov',
      description: 'Zisti troch dodávateľov a porovnaj ich.',
      status: 'in_progress',
      priority: 'high',
      assigneeAgentId: ROBIN_ID,
      assigneeUserId: null,
      createdByAgentId: null,
      createdByUserId: ME,
      conversationAgentId: null,
      executionPolicy: null,
      executionState: null,
      idempotencyKey: null,
      isHeld: false,
      reviewPolicy: 'anyone',
      createdAt: at,
      startedAt: at,
      updatedAt: at,
      ...patch,
    };
    this.issues.push(issue);
    return issue;
  }

  addComment(issueId: string, body: string, patch: Partial<BoardComment> = {}): BoardComment {
    const at = this.now();
    const comment: BoardComment = {
      id: randomUUID(),
      issueId,
      body,
      authorType: 'agent',
      authorAgentId: ROBIN_ID,
      authorUserId: null,
      clientRequestId: null,
      createdAt: at,
      updatedAt: at,
      deletedAt: null,
      ...patch,
    };
    this.comments.push(comment);
    this.touch(issueId, at);
    return comment;
  }

  addDocument(issueId: string, patch: Partial<BoardDocument> = {}): BoardDocument {
    const document: BoardDocument = {
      id: randomUUID(),
      issueId,
      key: 'report',
      title: 'Porovnanie dodávateľov',
      body: '# Porovnanie\n\nNajlacnejší je druhý dodávateľ.',
      latestRevisionId: randomUUID(),
      createdByAgentId: ROBIN_ID,
      updatedByAgentId: ROBIN_ID,
      updatedAt: this.now(),
      ...patch,
    };
    this.documents.push(document);
    return document;
  }

  addFile(issueId: string, patch: Partial<BoardFile> = {}): BoardFile {
    const bytes = patch.bytes ?? Buffer.from([0, 255, 128, 10]);
    const file: BoardFile = {
      id: randomUUID(),
      issueId,
      issueCommentId: null,
      originalFilename: 'cenník.pdf',
      contentType: 'application/pdf',
      byteSize: bytes.length,
      sha256: createHash('sha256').update(bytes).digest('hex'),
      createdByAgentId: null,
      createdByUserId: ME,
      createdAt: this.now(),
      bytes,
      ...patch,
    };
    this.files.push(file);
    return file;
  }

  addInteraction(
    issueId: string,
    kind: string,
    payload: Record<string, unknown>,
  ): BoardInteraction {
    const interaction: BoardInteraction = {
      id: randomUUID(),
      issueId,
      kind,
      status: 'pending',
      title: null,
      payload: { version: 1, ...payload },
      result: null,
    };
    this.interactions.push(interaction);
    this.touch(issueId);
    return interaction;
  }

  addApproval(issueId: string, patch: Partial<BoardApproval> = {}): BoardApproval {
    const approval: BoardApproval = {
      id: randomUUID(),
      issueId,
      type: 'request_board_approval',
      status: 'pending',
      payload: { title: 'Kúpiť licenciu', summary: 'Stojí 20 eur mesačne.' },
      decisionNote: null,
      updatedAt: this.now(),
      ...patch,
    };
    this.approvals.push(approval);
    return approval;
  }

  addDecision(issueId: string, patch: Partial<BoardDecision> = {}): BoardDecision {
    const decision: BoardDecision = {
      id: randomUUID(),
      companyId: BOARD_COMPANY_ID,
      originIssueId: issueId,
      title: 'Ktorého dodávateľa vybrať?',
      body: 'Obaja majú rovnakú cenu.',
      status: 'open',
      createdAt: this.now(),
      ...patch,
    };
    this.decisions.push(decision);
    return decision;
  }

  addRun(issueId: string, patch: Partial<BoardRun> = {}): BoardRun {
    const at = this.now();
    const run: BoardRun = {
      id: randomUUID(),
      issueId,
      agentId: ROBIN_ID,
      status: 'succeeded',
      createdAt: at,
      startedAt: at,
      finishedAt: null,
      ...patch,
    };
    this.runs.push(run);
    this.touchOwned(run);
    return run;
  }

  hold(run: BoardRun, patch: Partial<BoardHold> = {}): void {
    const issue = this.issue(run.issueId);
    if (issue === undefined) {
      return;
    }
    issue.executionBlocker = {
      recoveryActionId: randomUUID(),
      runId: run.id,
      cause: 'legacy_execution_requires_reconciliation',
      canRetry: run.status !== 'cancelled',
      canContinue: false,
      ...patch,
    };
    issue.activeRecoveryAction = { ownerType: 'board', status: 'active' };
    this.touch(issue.id);
  }

  strand(run: BoardRun): void {
    const issue = this.issue(run.issueId);
    if (issue === undefined) {
      return;
    }
    issue.status = 'blocked';
    issue.unblockDescriptor = null;
    issue.blockerAttention = {
      state: 'needs_attention',
      blockingTreeLive: false,
      unresolvedBlockerCount: 0,
    };
    issue.activeRecoveryAction = {
      ownerType: 'board',
      status: 'active',
      cause: 'stranded_assigned_issue',
      evidence: { latestRunId: run.id, latestRunStatus: run.status },
    };
    this.touch(issue.id);
  }

  settleHold(issue: BoardIssue): void {
    issue.status = 'blocked';
    issue.activeRecoveryAction = null;
    this.touch(issue.id);
  }

  issue(reference: string): BoardIssue | undefined {
    return this.issues.find(({ id, identifier }) => id === reference || identifier === reference);
  }

  endRun(run: BoardRun, status: string): void {
    run.status = status;
    run.finishedAt = this.now();
    this.touchOwned(run);
  }

  isStalled({ id, status, assigneeUserId, executionState }: BoardIssue): boolean {
    const isPending = (item: { issueId: string; status: string }) =>
      item.issueId === id && item.status === 'pending';
    return (
      status === 'in_review' &&
      assigneeUserId === null &&
      executionState?.status !== 'pending' &&
      !this.interactions.some(isPending) &&
      !this.approvals.some(isPending)
    );
  }

  wake(agentId: string | null, reason: string): void {
    if (agentId === null) {
      return;
    }
    this.wakes.push({ agentId, reason });
  }

  close(issue: BoardIssue): void {
    if (!CLOSED.has(issue.status)) {
      return;
    }
    this.interactions
      .filter(({ issueId, status }) => issueId === issue.id && status === 'pending')
      .forEach((interaction) => {
        interaction.status = 'expired';
      });
  }

  touch(issueId: string, at = this.now()): void {
    const issue = this.issue(issueId);
    if (issue !== undefined) {
      issue.updatedAt = at;
    }
  }

  private touchOwned({ issueId, agentId }: BoardRun): void {
    if (this.issue(issueId)?.assigneeAgentId === agentId) {
      this.touch(issueId);
    }
  }
}
