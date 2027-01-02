import type {
  AgentWorkAuthor,
  AgentWorkEntry,
  AgentWorkFile,
  AgentWorkStep,
} from '@relay/shared/domain';
import { z } from 'zod';
import { toIso } from '../../core/timestamp';
import { documentExcerpt } from './document-excerpt';
import { agentAuthorOf, agentNamed, isClosed, isMe, type PaperclipTask } from './paperclip-task';
import type {
  PaperclipAttachment,
  PaperclipComment,
  PaperclipDocument,
  PaperclipTaskRun,
} from './paperclip-work-schemas';

const UNTITLED_FILE = 'Príloha bez názvu';

export type TaskTimeline = Pick<
  PaperclipTask,
  | 'issue'
  | 'myUserId'
  | 'agents'
  | 'comments'
  | 'hasEarlier'
  | 'documents'
  | 'attachments'
  | 'runs'
  | 'liveRuns'
>;

interface Placed {
  readonly moment: number;
  readonly entry: AgentWorkEntry;
}

interface RunStep {
  readonly state: AgentWorkStep['state'];
  readonly label: (agent: string) => string;
}

const ABANDONED_RETRY: RunStep = {
  state: 'done',
  label: (agent) => `${agent}: ďalší pokus sa už nekoná`,
};

const RUN_STEPS: Readonly<Record<string, RunStep>> = {
  queued: { state: 'running', label: (agent) => `${agent} čaká v poradí` },
  running: { state: 'running', label: (agent) => `${agent} pracuje` },
  scheduled_retry: { state: 'running', label: (agent) => `${agent} to skúsi znova` },
  succeeded: { state: 'done', label: (agent) => `${agent}: práca dokončená` },
  cancelled: { state: 'done', label: (agent) => `${agent}: práca zastavená` },
  interrupted: { state: 'done', label: (agent) => `${agent}: práca prerušená` },
  failed: { state: 'failed', label: (agent) => `${agent}: práca zlyhala` },
  timed_out: { state: 'failed', label: (agent) => `${agent}: práci vypršal čas` },
};

const authorOf = (
  task: TaskTimeline,
  agentId: string | null | undefined,
  userId: string | null | undefined,
): AgentWorkAuthor => {
  if (agentId) {
    return { kind: 'agent', name: agentNamed(task, agentId) };
  }
  if (!userId) {
    return { kind: 'other', name: 'Paperclip' };
  }
  return isMe(task, userId) ? { kind: 'me', name: 'Ty' } : { kind: 'other', name: 'Iný človek' };
};

export const toFile = (file: PaperclipAttachment): AgentWorkFile => ({
  id: file.id,
  name: file.originalFilename || UNTITLED_FILE,
  size: file.byteSize ?? null,
  mimeType: file.contentType ?? null,
  canOpen: true,
});

const filesOf = (task: TaskTimeline, commentId: string | null): AgentWorkFile[] =>
  task.attachments
    .filter(({ issueCommentId }) => (issueCommentId ?? null) === commentId)
    .map(toFile)
    .reverse();

const placed = (at: string, entry: AgentWorkEntry): Placed => ({ moment: Date.parse(at), entry });

export const toAssignment = (task: TaskTimeline): AgentWorkEntry => {
  const { issue } = task;
  return {
    kind: 'message',
    id: issue.id,
    author: authorOf(task, issue.createdByAgentId, issue.createdByUserId),
    at: toIso(issue.createdAt),
    markdown: issue.description?.trim() ? issue.description : issue.title,
    streaming: false,
    files: filesOf(task, null),
    requestKey: null,
  };
};

const requestKeyOf = (task: TaskTimeline, comment: PaperclipComment): string | null =>
  !agentAuthorOf(comment) && comment.authorUserId && isMe(task, comment.authorUserId)
    ? (z.uuid().safeParse(comment.clientRequestId).data ?? null)
    : null;

const message = (task: TaskTimeline, comment: PaperclipComment): Placed =>
  placed(comment.createdAt, {
    kind: 'message',
    id: comment.id,
    author: authorOf(task, agentAuthorOf(comment), comment.authorUserId),
    at: toIso(comment.createdAt),
    markdown: comment.body,
    streaming: false,
    files: filesOf(task, comment.id),
    requestKey: requestKeyOf(task, comment),
  });

const documentCard = ({ id, key, title, body, updatedAt }: PaperclipDocument): Placed => {
  const shownTitle = title?.trim() ? title : key;
  return placed(updatedAt, {
    kind: 'document',
    id: `document:${id}`,
    key,
    title: shownTitle,
    excerpt: documentExcerpt(body, shownTitle),
    at: toIso(updatedAt),
  });
};

const stepOf = ({ issue }: TaskTimeline, status: string): RunStep | undefined =>
  status === 'scheduled_retry' && isClosed(issue) ? ABANDONED_RETRY : RUN_STEPS[status];

const step = (task: TaskTimeline, run: Omit<PaperclipTaskRun, 'finishedAt'>): Placed[] => {
  const shown = stepOf(task, run.status);
  const at = run.startedAt ?? run.createdAt;
  if (shown === undefined) {
    return [];
  }
  return [
    placed(at, {
      kind: 'step',
      id: `run:${run.runId}`,
      at: toIso(at),
      label: shown.label(agentNamed(task, run.agentId)),
      detail: null,
      state: shown.state,
    }),
  ];
};

const runsOf = ({ runs, liveRuns }: TaskTimeline): Omit<PaperclipTaskRun, 'finishedAt'>[] => {
  const live = liveRuns.map(({ id, ...run }) => ({ ...run, runId: id }));
  const liveIds = new Set(live.map(({ runId }) => runId));
  return [...runs.filter(({ runId }) => !liveIds.has(runId)), ...live];
};

export const toEntries = (
  task: TaskTimeline,
  before = Number.POSITIVE_INFINITY,
): AgentWorkEntry[] => {
  const [oldest] = task.comments;
  const from = task.hasEarlier && oldest ? Date.parse(oldest.createdAt) : Number.NEGATIVE_INFINITY;
  const around = [
    ...task.documents.map(documentCard),
    ...runsOf(task).flatMap((run) => step(task, run)),
  ].filter(({ moment }) => moment >= from && moment < before);
  const spoken = task.comments
    .filter(({ deletedAt }) => !deletedAt)
    .map((comment) => message(task, comment));
  return [...spoken, ...around]
    .sort((left, right) => left.moment - right.moment)
    .map(({ entry }) => entry);
};
