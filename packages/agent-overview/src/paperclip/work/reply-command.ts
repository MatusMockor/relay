import type { AgentWorkReplyOf } from '../../work/agent-work-source';
import { hasOwnerComment } from './owner-comment';
import { refused } from './paperclip-work-refusal';
import { planReply } from './reply-plan';
import { readTask } from './task-reader';
import { fileNames, type UploadDeps, type UploadedFiles } from './uploaded-files';
import type { PaperclipCommand } from './work-delivery';

export interface ReplyDeps extends UploadDeps {
  readonly uploads: UploadedFiles;
}

export const replyCommand = (
  { ref, text, files, requestKey }: AgentWorkReplyOf<'paperclip'>,
  { reads, writes, uploads }: ReplyDeps,
): PaperclipCommand<null> => ({
  send: async () => {
    const plan = planReply(await readTask(reads, ref));
    if (plan.kind === 'refused') {
      throw refused(plan.reason);
    }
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
