import { isClosed, type PaperclipTask } from './paperclip-task';
import type { IssueChange } from './paperclip-work-writes';
import { type ResponsibleAgent, responsibleAgentOf } from './responsible-agent';
import { isHeldBySomeoneElse, isMyStage } from './task-stage';

export type ReplyPlan =
  | { readonly kind: 'refused'; readonly reason: string }
  | { readonly kind: 'conversation' }
  | { readonly kind: 'comment'; readonly change: IssueChange };

const UNREACHABLE: Readonly<Record<Exclude<ResponsibleAgent['kind'], 'known'>, string>> = {
  gone: 'Agent tejto úlohy už nie je dostupný. Priraď ju v Paperclipe inému.',
  none: 'Úloha nemá agenta, ktorý by správu dostal. Priraď ju v Paperclipe.',
  ambiguous:
    'Na úlohe pracovalo viac agentov a nie je jasné, komu správa patrí. Priraď ju v Paperclipe.',
};

const handOver = (task: PaperclipTask, agentId: string): IssueChange =>
  task.issue.assigneeAgentId === agentId ? {} : { assigneeAgentId: agentId, assigneeUserId: null };

export const planReply = (task: PaperclipTask): ReplyPlan => {
  const responsible = responsibleAgentOf(task);
  if (responsible.kind !== 'known') {
    return { kind: 'refused', reason: UNREACHABLE[responsible.kind] };
  }
  if (task.issue.conversationAgentId) {
    return { kind: 'conversation' };
  }
  if (isHeldBySomeoneElse(task)) {
    return {
      kind: 'refused',
      reason: 'Úlohu má teraz u seba iný človek. Správa by mu ju vzala, napíš ju v Paperclipe.',
    };
  }
  if (isMyStage(task)) {
    return {
      kind: 'refused',
      reason: 'Úloha čaká na tvoje rozhodnutie. Pripomienky pošli cez „Vrátiť na dopracovanie“.',
    };
  }
  return {
    kind: 'comment',
    change: {
      ...handOver(task, responsible.agent.id),
      ...(isClosed(task.issue) ? { status: 'todo' } : {}),
    },
  };
};

export const planReturn = (task: PaperclipTask): ReplyPlan => {
  const responsible = responsibleAgentOf(task);
  if (responsible.kind !== 'known') {
    return { kind: 'refused', reason: UNREACHABLE[responsible.kind] };
  }
  if (!isMyStage(task)) {
    return {
      kind: 'comment',
      change: { status: 'todo', ...handOver(task, responsible.agent.id) },
    };
  }
  if (!task.issue.executionState?.returnAssignee?.agentId) {
    return {
      kind: 'refused',
      reason: 'Paperclip pri tejto úlohe nevie, ktorému agentovi ju vrátiť. Vyrieš to v ňom.',
    };
  }
  return { kind: 'comment', change: { status: 'in_progress' } };
};
