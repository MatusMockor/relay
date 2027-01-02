import {
  type AgentRunState,
  type AgentWorkAgent,
  type AgentWorkReply,
  type AgentWorkRequest,
  type AgentWorkStep,
} from '@relay/shared/domain';
import { toIso } from '../../core/timestamp';
import type { SourceWorkDetail } from '../../work/agent-work-source';
import { endingOf } from '../paperclip-endings';
import { liveStateOf } from '../paperclip-live-facts';
import { isBlockedOnOwner, taskStateOf } from '../paperclip-task-state';
import { isClosed, type PaperclipTask, refOfIssue } from './paperclip-task';
import { replyNoticeOf } from './reply-notice';
import { planReply } from './reply-plan';
import { responsibleAgentOf } from './responsible-agent';
import { toAssignment, toEntries } from './task-entries';
import { toRequests } from './task-requests';
import { replyKeyOf } from './reply-key';
import { stopKeyOf } from './stop-key';
import { outputsOf } from './task-outputs';
import { lastRunOf, needsRecovery, retryOf } from './task-run';

const PRIORITIES: Readonly<Record<string, string>> = {
  critical: 'Kritická',
  high: 'Vysoká',
  medium: 'Stredná',
  low: 'Nízka',
};

const HUMAN_OWNERS = new Set(['board', 'user']);

const stateOf = (task: PaperclipTask, requests: readonly AgentWorkRequest[]): AgentRunState => {
  const { issue, liveRuns } = task;
  const state = taskStateOf({
    issueStatus: issue.status,
    isWaiting: requests.length > 0,
    live: liveRuns.map(liveStateOf),
    lastRun: lastRunOf(task)?.status,
    isHeld:
      isBlockedOnOwner(issue) || HUMAN_OWNERS.has(issue.activeRecoveryAction?.ownerType ?? ''),
  });
  return state ?? 'working';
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

const holdNotice = (task: PaperclipTask): AgentWorkStep[] => {
  if (!needsRecovery(task)) {
    return [];
  }
  return [
    {
      kind: 'step',
      id: `held:${task.issue.id}`,
      at: null,
      label: 'Obnov v Paperclipe',
      detail:
        'Nie je isté, čo posledný beh stihol vykonať, preto Paperclip nový nespustí. Over to v ňom alebo zadaj prácu ako novú úlohu.',
      state: 'failed',
    },
  ];
};

const pauseNotice = (task: PaperclipTask): AgentWorkStep[] => {
  if (!task.isPaused) {
    return [];
  }
  return [
    {
      kind: 'step',
      id: `paused:${task.issue.id}`,
      at: null,
      label: 'Pozastavené v Paperclipe',
      detail:
        'Úloha alebo jej nadradená úloha je pozastavená, preto nový pokus nezačne. Spusti ju znova v Paperclipe.',
      state: 'failed',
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
    entries: [
      toAssignment(task),
      ...toEntries(task),
      ...closedNotice(task),
      ...holdNotice(task),
      ...pauseNotice(task),
    ],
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
