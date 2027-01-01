import type { AgentWorkReplyOf } from '../../work/agent-work-source';
import { hasOwnerComment } from './owner-comment';
import type { PaperclipTask } from './paperclip-task';
import { changed, refused } from './paperclip-work-refusal';
import { planReply, type ReplyPlan } from './reply-plan';
import { readTask } from './task-reader';
import { fileNames, type UploadDeps, type UploadedFiles } from './uploaded-files';
import type { PaperclipCommand } from './work-delivery';
import { replyKeyOf } from './reply-key';

type SentPlan = Exclude<ReplyPlan, { kind: 'refused' }>;

export interface ReplyDeps extends UploadDeps {
  readonly uploads: UploadedFiles;
}

const expectedPlan = (task: PaperclipTask, replyKey: string): SentPlan => {
  if (replyKeyOf(task) !== replyKey) {
    throw changed('Úloha sa medzitým zmenila a správa sa neodoslala. Pozri si ju znova.');
  }
  const plan = planReply(task);
  if (plan.kind === 'refused') {
    throw refused(plan.reason);
  }
  return plan;
};

export const replyCommand = (
  { ref, text, files, requestKey, replyKey }: AgentWorkReplyOf<'paperclip'>,
  { reads, writes, uploads }: ReplyDeps,
): PaperclipCommand<null> => ({
  send: async () => {
    const first = expectedPlan(await readTask(reads, ref), replyKey);
    const attachmentIds = await uploads.store(
      { reads, writes },
      {
        companyId: ref.companyId,
        issueId: ref.issueId,
        isNewTask: false,
        files,
        consequence: 'Správa sa neodoslala.',
      },
    );
    const plan = files.length === 0 ? first : expectedPlan(await readTask(reads, ref), replyKey);
    const comment = {
      text: text.trim() === '' ? fileNames(files) : text,
      requestKey,
      attachmentIds,
    };
    if (plan.kind === 'conversation') {
      await writes.say(ref.issueId, comment);
      uploads.forget(ref.issueId);
      return null;
    }
    await writes.change(ref.issueId, plan.change, comment);
    uploads.forget(ref.issueId);
    return null;
  },
  landed: async () =>
    (await hasOwnerComment(reads, ref.issueId, requestKey)) ? { value: null } : null,
});
