import type { PaperclipWorkRef } from '@relay/shared/domain';
import type { AgentWorkStartOf } from '../../work/agent-work-source';
import { LostAnswerError } from './lost-answer-error';
import { refOfIssue } from './paperclip-task';
import { refused } from './paperclip-work-refusal';
import type { PaperclipStoredIssue } from './paperclip-work-schemas';
import type { ReplyDeps } from './reply-command';
import { isAvailable } from './responsible-agent';
import { type UnfinishedStarts, WAITING_STATUS } from './unfinished-starts';
import type { PaperclipCommand } from './work-delivery';

export interface StartDeps extends ReplyDeps {
  readonly unfinished: UnfinishedStarts;
}

const release = async (
  { reads, writes }: ReplyDeps,
  { id, status }: PaperclipStoredIssue,
): Promise<void> => {
  if (status !== WAITING_STATUS) {
    return;
  }
  try {
    await writes.change(id, { status: 'todo' });
  } catch (error) {
    if (!(error instanceof LostAnswerError)) {
      throw error;
    }
    const current = await reads.issue(id).catch(() => null);
    if (current === null || current.status === WAITING_STATUS) {
      throw error;
    }
  }
};

export const startCommand = (
  { work, requestKey }: AgentWorkStartOf<'paperclip'>,
  deps: StartDeps,
): PaperclipCommand<PaperclipWorkRef> => ({
  send: async () => {
    const { reads, writes, uploads, unfinished } = deps;
    const agent = (await reads.agents(work.companyId)).find(({ id }) => id === work.agentId);
    if (agent === undefined || !isAvailable(agent)) {
      throw refused('Tento agent už nie je dostupný. Vyber iného.');
    }
    const issue =
      (await unfinished.find(work, reads)) ??
      (await writes.create({
        companyId: work.companyId,
        agentId: work.agentId,
        text: work.text,
        status: work.files.length === 0 ? 'todo' : WAITING_STATUS,
        requestKey,
      }));
    try {
      await uploads.store(deps, {
        companyId: issue.companyId,
        issueId: issue.id,
        isNewTask: true,
        files: work.files,
        consequence: `Úloha ${issue.identifier ?? ''} je založená, ale agent ešte nezačal. Keď pošleš rovnaký text znova, bude sa v nej pokračovať.`,
      });
      await release(deps, issue);
    } catch (error) {
      unfinished.keep(work, issue.id);
      throw error;
    }
    unfinished.forget(work);
    uploads.forget(issue.id);
    return refOfIssue(issue);
  },
  landed: () => Promise.resolve(null),
});
