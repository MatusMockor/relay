import { createHash } from 'node:crypto';
import type { PaperclipTask } from './paperclip-task';
import { planReply } from './reply-plan';
import { responsibleAgentOf } from './responsible-agent';
import { questionsEndedByReply } from './superseded-questions';
import { needsRecovery } from './task-run';

const keyOf = (meaning: unknown): string =>
  createHash('sha256').update(JSON.stringify(meaning)).digest('hex');

export const replyKeyOf = (task: PaperclipTask): string => {
  const responsible = responsibleAgentOf(task);
  return `reply:${keyOf([
    planReply(task),
    responsible.kind === 'known' ? responsible.agent.id : responsible.kind,
    task.issue.status === 'blocked',
    needsRecovery(task),
    questionsEndedByReply(task),
  ])}`;
};
