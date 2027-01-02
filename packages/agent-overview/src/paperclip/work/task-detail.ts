import {
  type AgentRunState,
  type AgentWorkAgent,
  type AgentWorkReply,
  type AgentWorkRequest,
  type AgentWorkStep,
} from '@relay/shared/domain';
import { toIso } from '../../core/timestamp';
import type { SourceWorkDetail } from '../../work/agent-work-source';
import { endingOf, finishedStateOf } from '../paperclip-endings';
import { isClosed, type PaperclipTask, refOfIssue } from './paperclip-task';
import { replyNoticeOf } from './reply-notice';
import { planReply } from './reply-plan';
import { responsibleAgentOf } from './responsible-agent';
import { toAssignment, toEntries } from './task-entries';
import { toRequests } from './task-requests';
import { replyKeyOf } from './reply-key';
import { stopKeyOf } from './stop-key';
import { outputsOf } from './task-outputs';
import { lastRunOf, retryOf } from './task-run';

const PRIORITIES: Readonly<Record<string, string>> = {
  critical: 'Kritická',
  high: 'Vysoká',
  medium: 'Stredná',
  low: 'Nízka',
};

const lastRunState = (task: PaperclipTask): AgentRunState | null =>
  finishedStateOf(lastRunOf(task)?.status ?? '');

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
  const lastState = lastRunState(task);
  if (lastState !== 'failed' && task.issue.status === 'blocked') {
    return 'needsMe';
  }
  return lastState ?? 'working';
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

const closedNotice = (task: PaperclipTask): AgentWorkStep[] => {
  if (!isClosed(task.issue)) {
    return [];
  }
  return [
    {
      kind: 'step',
      id: `closed:${task.issue.id}`,
      at: null,
      label: task.issue.status === 'done' ? 'Úloha je hotová' : 'Úloha je zrušená',
      detail: null,
      state: 'done',
    },
  ];
};

export const toWorkDetail = (task: PaperclipTask): SourceWorkDetail => {
  const { issue } = task;
  const requests = toRequests(task);
  const state = stateOf(task, requests);
  const reply = replyOf(task);
  return {
    ref: refOfIssue(issue),
    title: issue.title,
    state,
    place: task.companyName,
    code: issue.identifier ?? null,
    priority: PRIORITIES[issue.priority ?? ''] ?? issue.priority ?? null,
    startedAt: toIso(issue.startedAt ?? issue.createdAt),
    updatedAt: toIso(issue.updatedAt),
    agent: agentOf(task),
    entries: [toAssignment(task), ...toEntries(task), ...closedNotice(task)],
    hasEarlier: task.hasEarlier,
    requests,
    working: task.liveRuns.length > 0,
    stopKey: stopKeyOf(task.liveRuns),
    reply,
    replyKey: replyKeyOf(task),
    replyNotice: replyNoticeOf(task),
    acceptsFiles: reply.allowed,
    ending: state === 'done' ? endingOf(issue.status, lastRunOf(task)?.status ?? null) : null,
    workingRuns: task.liveRuns.length,
    outputs: outputsOf(task),
    retry: state === 'failed' ? retryOf(task) : null,
  };
};
