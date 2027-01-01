import { isClosed, type PaperclipTask } from './paperclip-task';
import { planReply } from './reply-plan';
import { responsibleAgentOf } from './responsible-agent';

export const replyNoticeOf = (task: PaperclipTask): string | null => {
  const plan = planReply(task);
  const responsible = responsibleAgentOf(task);
  if (plan.kind === 'refused' || responsible.kind !== 'known') {
    return null;
  }
  const { name } = responsible.agent;
  if (isClosed(task.issue)) {
    return `Tvoja správa úlohu znova otvorí a pošle ju agentovi ${name}.`;
  }
  if (plan.kind === 'comment' && plan.change.assigneeAgentId !== undefined) {
    return `Tvoja správa odovzdá úlohu agentovi ${name}.`;
  }
  return task.issue.status === 'blocked'
    ? `Úloha je zablokovaná. Ak už nečaká na inú úlohu, tvoja správa ju znova spustí.`
    : null;
};
