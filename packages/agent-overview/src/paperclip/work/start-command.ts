import type { PaperclipWorkRef } from '@relay/shared/domain';
import type { AgentWorkStartOf } from '../../work/agent-work-source';
import { AgentSourceError } from '../../core/agent-source-error';
import { LostAnswerError } from './lost-answer-error';
import { refOfIssue } from './paperclip-task';
import { refused } from './paperclip-work-refusal';
import type { PaperclipStoredIssue } from './paperclip-work-schemas';
import type { ReplyDeps } from './reply-command';
import { isAvailable } from './responsible-agent';
import { UnfinishedStartError } from './unfinished-start-error';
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

const assertOnlyChosenFiles = async (
  { reads }: ReplyDeps,
  { id, status }: PaperclipStoredIssue,
  chosen: readonly string[],
): Promise<void> => {
  if (status !== WAITING) {
    return;
  }
  const others = (await reads.attachments(id)).filter((file) => !chosen.includes(file.id));
  if (others.length > 0) {
    const names = others.map(({ originalFilename }) => originalFilename ?? 'bez názvu').join(', ');
    throw refused(
      `Sú na nej aj súbory, ktoré si teraz nevybral: ${names}. Vyrieš to v Paperclipe.`,
    );
  }
};

const unfinished = ({ identifier }: PaperclipStoredIssue, error: unknown): unknown => {
  if (!(error instanceof AgentSourceError)) {
    return error;
  }
  return new UnfinishedStartError(
    `Úloha ${identifier ?? ''} je založená, ale nie je isté, či agent začal. ${error.message} Opakované odoslanie bude pokračovať v nej.`,
    error,
  );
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
    try {
      const chosen = await uploads.store(deps, {
        companyId: issue.companyId,
        issueId: issue.id,
        isNewTask: true,
        files: work.files,
      });
      await assertOnlyChosenFiles(deps, issue, chosen);
      await release(deps, issue);
    } catch (error) {
      throw unfinished(issue, error);
    }
    uploads.forget(issue.id);
    return refOfIssue(issue);
  },
  landed: () => Promise.resolve(null),
});
