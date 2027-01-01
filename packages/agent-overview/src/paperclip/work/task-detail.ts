import type {
  AgentRunState,
  AgentWorkAgent,
  AgentWorkDetail,
  AgentWorkReply,
  AgentWorkRequest,
  AgentWorkStep,
} from '@relay/shared/domain';
import { toIso } from '../../core/timestamp';
import { isClosed, type PaperclipTask, refOfIssue } from './paperclip-task';
import { planReply } from './reply-plan';
import { responsibleAgentOf } from './responsible-agent';
import { stopKeyOf } from './stop-key';
import { toEntries } from './task-entries';
import { toRequests } from './task-requests';

const PRIORITIES: Readonly<Record<string, string>> = {
  critical: 'Kritická',
  high: 'Vysoká',
  medium: 'Stredná',
  low: 'Nízka',
};

const FAILED_RUNS = new Set(['failed', 'timed_out']);

const stateOf = (task: PaperclipTask, requests: readonly AgentWorkRequest[]): AgentRunState => {
  if (requests.length > 0) {
    return 'needsMe';
  }
  if (task.liveRuns.length > 0) {
    return 'working';
  }
  if (isClosed(task.issue)) {
    return 'done';
  }
  if (FAILED_RUNS.has(task.runs.at(0)?.status ?? '')) {
    return 'failed';
  }
  return task.issue.status === 'blocked' ? 'needsMe' : 'working';
};

const agentOf = (task: PaperclipTask): AgentWorkAgent | null => {
  const responsible = responsibleAgentOf(task);
  if (responsible.kind !== 'known') {
    return null;
  }
  const { id, name, status } = responsible.agent;
  const isPaused = status === 'paused';
  return { id, name, state: isPaused ? 'paused' : 'ready', canResume: isPaused };
};

const replyOf = (task: PaperclipTask): AgentWorkReply => {
  const plan = planReply(task);
  return plan.kind === 'refused' ? { allowed: false, reason: plan.reason } : { allowed: true };
};

const closedNotice = (
  task: PaperclipTask,
  reply: AgentWorkReply,
  agent: AgentWorkAgent | null,
): AgentWorkStep[] => {
  if (!isClosed(task.issue)) {
    return [];
  }
  return [
    {
      kind: 'step',
      id: `closed:${task.issue.id}`,
      at: null,
      label: task.issue.status === 'done' ? 'Úloha je hotová' : 'Úloha je zrušená',
      detail:
        reply.allowed && agent !== null
          ? `Tvoja správa ju znova otvorí a pošle agentovi ${agent.name}.`
          : null,
      state: 'done',
    },
  ];
};

export const toWorkDetail = (task: PaperclipTask): AgentWorkDetail => {
  const { issue } = task;
  const requests = toRequests(task);
  const reply = replyOf(task);
  const agent = agentOf(task);
  return {
    ref: refOfIssue(issue),
    title: issue.title,
    state: stateOf(task, requests),
    place: task.companyName,
    code: issue.identifier ?? null,
    priority: PRIORITIES[issue.priority ?? ''] ?? issue.priority ?? null,
    startedAt: toIso(issue.startedAt ?? issue.createdAt),
    updatedAt: toIso(issue.updatedAt),
    agent,
    entries: [...toEntries(task), ...closedNotice(task, reply, agent)],
    hasEarlier: task.hasEarlier,
    requests,
    working: task.liveRuns.length > 0,
    stopKey: stopKeyOf(task.liveRuns),
    reply,
    replyKey: JSON.stringify([isClosed(issue), agent?.id ?? null]),
    replyNotice: null,
    acceptsFiles: reply.allowed,
  };
};
