import type { PaperclipWorkRef } from '@relay/shared/domain';
import type { AgentWorkStartOf } from '../../work/agent-work-source';
import { LostAnswerError } from './lost-answer-error';
import { refOfIssue } from './paperclip-task';
import { refused } from './paperclip-work-refusal';
import type { PaperclipStoredIssue } from './paperclip-work-schemas';
import type { ReplyDeps } from './reply-command';
import { isAvailable } from './responsible-agent';
import type { PaperclipCommand } from './work-delivery';

const WAITING = 'backlog';

const release = async (
  { reads, writes }: ReplyDeps,
  { id, status }: PaperclipStoredIssue,
): Promise<void> => {
  if (status !== WAITING) {
    return;
  }
  try {
    await writes.change(id, { status: 'todo' });
  } catch (error) {
    if (!(error instanceof LostAnswerError)) {
      throw error;
    }
    const current = await reads.issue(id).catch(() => null);
    if (current === null || current.status === WAITING) {
      throw error;
    }
  }
};

export const startCommand = (
  { work, requestKey }: AgentWorkStartOf<'paperclip'>,
  deps: ReplyDeps,
): PaperclipCommand<PaperclipWorkRef> => ({
  send: async () => {
    const { reads, writes, uploads } = deps;
    const agent = (await reads.agents(work.companyId)).find(({ id }) => id === work.agentId);
    if (agent === undefined || !isAvailable(agent)) {
      throw refused('Tento agent už nie je dostupný. Vyber iného.');
    }
    const issue = await writes.create({
      companyId: work.companyId,
      agentId: work.agentId,
      text: work.text,
      status: work.files.length === 0 ? 'todo' : WAITING,
      requestKey,
    });
    await uploads.store(writes, {
      requestKey,
      companyId: issue.companyId,
      issueId: issue.id,
      files: work.files,
      consequence: `Úloha ${issue.identifier ?? ''} je založená, ale agent ešte nezačal.`,
    });
    await release(deps, issue);
    uploads.forget(requestKey);
    return refOfIssue(issue);
  },
  landed: () => Promise.resolve(null),
});
