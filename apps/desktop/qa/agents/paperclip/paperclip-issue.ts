import { randomUUID } from 'node:crypto';

export const BOARD = 'local-board';

export type PaperclipAgentStatus = 'idle' | 'running' | 'paused';

export interface DeskAgent {
  readonly id: string;
  readonly name: string;
  readonly role?: string;
  status: PaperclipAgentStatus;
}

export interface DeskCompany {
  readonly id: string;
  readonly name: string;
  readonly status: string;
  readonly issuePrefix: string;
  readonly agents: DeskAgent[];
}

export interface DeskComment {
  readonly id: string;
  readonly body: string;
  readonly authorType: 'user' | 'agent';
  readonly authorAgentId: string | null;
  readonly authorUserId: string | null;
  readonly clientRequestId: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface DeskDocument {
  readonly id: string;
  readonly key: string;
  readonly title: string;
  readonly body: string;
  readonly latestRevisionId: string;
  readonly createdByAgentId: string | null;
  readonly updatedByAgentId: string | null;
  readonly updatedAt: string;
}

export interface DeskFile {
  readonly id: string;
  issueCommentId: string | null;
  readonly originalFilename: string;
  readonly contentType: string;
  readonly byteSize: number;
  readonly content: string;
  readonly sha256: string;
  readonly createdByUserId: string;
}

export interface DeskInteraction {
  readonly id: string;
  readonly kind: string;
  readonly title: string | null;
  readonly payload: unknown;
  readonly createdByAgentId?: string | null;
  status: string;
}

export type SilenceLevel = 'ok' | 'suspicious' | 'critical' | 'snoozed';

export interface DeskSilence {
  readonly level: SilenceLevel;
  readonly silenceStartedAt: string;
  readonly silenceAgeMs: number;
  readonly lastOutputAt: string;
  readonly snoozedUntil: string | null;
}

export interface DeskRun {
  readonly id: string;
  readonly agentId: string;
  status: string;
  readonly error?: string | null;
  readonly retryOfRunId?: string | null;
  readonly continuationAttempt?: number;
  outputSilence?: DeskSilence | null;
  readonly createdAt: string;
  readonly startedAt: string | null;
  finishedAt: string | null;
}

export interface DeskIssue {
  readonly id: string;
  readonly companyId: string;
  readonly identifier: string;
  readonly title: string;
  readonly description: string;
  readonly priority: string;
  readonly createdAt: string;
  readonly createdByUserId: string;
  readonly idempotencyKey: string | null;
  status: string;
  assigneeAgentId: string | null;
  assigneeUserId: string | null;
  updatedAt: string;
  readonly comments: DeskComment[];
  readonly documents: DeskDocument[];
  readonly files: DeskFile[];
  readonly interactions: DeskInteraction[];
  readonly runs: DeskRun[];
}

export type NewDeskIssue = Pick<DeskIssue, 'companyId' | 'identifier' | 'title'> &
  Partial<DeskIssue>;

export const minutesAgo = (minutes: number): string =>
  new Date(Date.now() - minutes * 60_000).toISOString();

export const deskIssue = (issue: NewDeskIssue): DeskIssue => ({
  id: randomUUID(),
  description: issue.title,
  priority: 'medium',
  createdAt: minutesAgo(30),
  createdByUserId: BOARD,
  idempotencyKey: null,
  status: 'todo',
  assigneeAgentId: null,
  assigneeUserId: null,
  updatedAt: issue.createdAt ?? minutesAgo(30),
  comments: [],
  documents: [],
  files: [],
  interactions: [],
  runs: [],
  ...issue,
});

export const deskRun = (agentId: string, status: string, minutes: number): DeskRun => ({
  id: randomUUID(),
  agentId,
  status,
  createdAt: minutesAgo(minutes),
  startedAt: minutesAgo(minutes),
  finishedAt: status === 'running' ? null : minutesAgo(minutes - 1),
});

export const silentFor = (level: SilenceLevel, minutes: number): DeskSilence => ({
  level,
  silenceStartedAt: minutesAgo(minutes),
  silenceAgeMs: minutes * 60_000,
  lastOutputAt: minutesAgo(minutes),
  snoozedUntil: level === 'snoozed' ? minutesAgo(-60) : null,
});

export const finishRun = (run: DeskRun, status: string): void => {
  if (run.finishedAt === null) {
    Object.assign(run, { status, finishedAt: new Date().toISOString() });
  }
};

export const agentComment = (agentId: string, body: string, at: string): DeskComment => ({
  id: randomUUID(),
  body,
  authorType: 'agent',
  authorAgentId: agentId,
  authorUserId: null,
  clientRequestId: null,
  createdAt: at,
  updatedAt: at,
});

export const ownerComment = (body: string, clientRequestId: string | null): DeskComment => {
  const at = new Date().toISOString();
  return {
    id: randomUUID(),
    body,
    authorType: 'user',
    authorAgentId: null,
    authorUserId: BOARD,
    clientRequestId,
    createdAt: at,
    updatedAt: at,
  };
};

export const deskDocument = (
  agentId: string,
  document: Pick<DeskDocument, 'key' | 'title' | 'body' | 'updatedAt'>,
): DeskDocument => ({
  id: randomUUID(),
  latestRevisionId: randomUUID(),
  createdByAgentId: agentId,
  updatedByAgentId: agentId,
  ...document,
});
