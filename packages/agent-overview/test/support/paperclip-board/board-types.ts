export interface BoardPrincipal {
  type: 'agent' | 'user';
  agentId: string | null;
  userId: string | null;
}

export interface BoardStage {
  status: 'pending' | 'completed' | 'changes_requested';
  currentStageId: string | null;
  currentParticipant: BoardPrincipal | null;
  returnAssignee: BoardPrincipal | null;
}

export interface BoardIssue {
  id: string;
  companyId: string;
  identifier: string;
  title: string;
  description: string | null;
  status: string;
  priority: string;
  assigneeAgentId: string | null;
  assigneeUserId: string | null;
  createdByAgentId: string | null;
  createdByUserId: string | null;
  conversationAgentId: string | null;
  executionPolicy: { stages: { id: string; type: 'review' | 'approval' }[] } | null;
  executionState: BoardStage | null;
  idempotencyKey: string | null;
  isHeld: boolean;
  reviewPolicy: 'anyone' | 'human_denied';
  createdAt: string;
  startedAt: string | null;
  updatedAt: string;
  blockerAttention?: { state: string; blockingTreeLive: boolean; unresolvedBlockerCount?: number };
  executionBlocker?: BoardHold | null;
  activeRecoveryAction?: BoardRecovery | null;
  unblockDescriptor?: { owner: BoardPrincipal; action: string } | null;
}

export interface BoardRecovery {
  ownerType: string;
  status: string;
  cause?: string;
  evidence?: { latestRunId: string; latestRunStatus: string };
}

export interface BoardHold {
  recoveryActionId: string | null;
  runId: string | null;
  cause: string;
  canRetry: boolean;
  canContinue: boolean;
}

export interface BoardComment {
  id: string;
  issueId: string;
  body: string;
  authorType: 'user' | 'agent' | 'system';
  authorAgentId: string | null;
  authorUserId: string | null;
  clientRequestId: string | null;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface BoardDocument {
  id: string;
  issueId: string;
  key: string;
  title: string | null;
  body: string;
  latestRevisionId: string;
  createdByAgentId: string | null;
  updatedByAgentId: string | null;
  updatedAt: string;
}

export interface BoardFile {
  id: string;
  issueId: string;
  issueCommentId: string | null;
  originalFilename: string;
  contentType: string;
  byteSize: number;
  sha256: string;
  createdByAgentId: string | null;
  createdByUserId: string | null;
  createdAt: string;
  bytes: Buffer;
}

export interface BoardInteraction {
  id: string;
  issueId: string;
  kind: string;
  status: string;
  title: string | null;
  payload: Record<string, unknown>;
  result: unknown;
  acceptanceBlocker?: string;
}

export interface BoardApproval {
  id: string;
  issueId: string;
  type: string;
  status: string;
  payload: Record<string, unknown>;
  decisionNote: string | null;
  updatedAt: string;
}

export interface BoardDecision {
  id: string;
  companyId: string;
  originIssueId: string | null;
  title: string;
  body: string;
  status: string;
  createdAt: string;
}

export interface BoardRun {
  id: string;
  issueId: string;
  contextIssueId?: string | null;
  agentId: string;
  status: string;
  createdAt: string;
  startedAt: string | null;
  finishedAt: string | null;
  errorCode?: string;
  execution?: { phase: string; recoveryOwner: string | null };
  retryOfRunId?: string | null;
}

export interface BoardAgent {
  id: string;
  name: string;
  status: string;
  role?: string;
  title?: string | null;
}

export interface BoardWake {
  readonly agentId: string;
  readonly reason: string;
}

export interface BoardCall {
  readonly params: URLSearchParams;
  readonly json: unknown;
  readonly bytes: Buffer;
  readonly contentType: string;
  readonly ids: readonly string[];
}

export interface BoardReply {
  readonly status: number;
  readonly body: unknown;
  readonly file?: BoardFile;
}

export interface BoardRoute {
  readonly method: string;
  readonly path: RegExp;
  handle(call: BoardCall): BoardReply | Promise<BoardReply>;
}

export const storedLines = (text: string): string =>
  text.replaceAll('\\r\\n', '\n').replaceAll('\\n', '\n').replaceAll('\\r', '\n');

export const ok = (body: unknown, status = 200): BoardReply => ({ status, body });

export const fail = (status: number, error: string, code?: string): BoardReply => ({
  status,
  body: { error, ...(code === undefined ? {} : { code }) },
});

export const invalid = (): BoardReply => fail(400, 'Validation error');
