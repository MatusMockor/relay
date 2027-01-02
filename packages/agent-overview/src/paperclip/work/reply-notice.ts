import { isClosed, type PaperclipTask } from './paperclip-task';
import { planReply, type ReplyPlan } from './reply-plan';
import { responsibleAgentOf } from './responsible-agent';
import { questionsEndedByReply } from './superseded-questions';
import { needsRecovery } from './task-run';

const recipientNotice = (task: PaperclipTask, plan: ReplyPlan, name: string): string | null => {
  if (isClosed(task.issue)) {
    return `Tvoja správa úlohu znova otvorí a pošle ju agentovi ${name}.`;
  }
  return plan.kind === 'comment' && plan.change.assigneeAgentId !== undefined
    ? `Tvoja správa odovzdá úlohu agentovi ${name}.`
    : null;
};

const blockedNotice = (task: PaperclipTask): string | null => {
  if (needsRecovery(task)) {
    return 'Tvoja správa sa uloží, ale agent možno začne, až keď úlohu obnovíš v Paperclipe.';
  }
  return task.issue.status === 'blocked'
    ? 'Úloha je zablokovaná. Ak už nečaká na inú úlohu, tvoja správa ju znova spustí.'
    : null;
};

const questionsNotice = (task: PaperclipTask): string | null => {
  const { length } = questionsEndedByReply(task);
  if (length === 0) {
    return null;
  }
  return length === 1
    ? 'Otvorená otázka agenta tým prestane platiť.'
    : 'Otvorené otázky agenta tým prestanú platiť.';
};

export const replyNoticeOf = (task: PaperclipTask): string | null => {
  const plan = planReply(task);
  const responsible = responsibleAgentOf(task);
  if (plan.kind === 'refused' || responsible.kind !== 'known') {
    return null;
  }
  const notices = [
    recipientNotice(task, plan, responsible.agent.name),
    blockedNotice(task),
    questionsNotice(task),
  ].filter((notice) => notice !== null);
  return notices.length === 0 ? null : notices.join(' ');
};
