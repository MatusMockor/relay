import type { AgentWorkUpload, PaperclipWorkRef } from '@relay/shared/domain';
import { AgentSourceError } from '../../core/agent-source-error';
import { AgentWorkError } from '../../work/agent-work-error';
import type { AgentWorkReplyOf } from '../../work/agent-work-source';
import { hasOwnerComment } from './owner-comment';
import type { PaperclipTask } from './paperclip-task';
import { changed, refused } from './paperclip-work-refusal';
import { planReply, type ReplyPlan } from './reply-plan';
import { readTask } from './task-reader';
import { LostAnswerError } from './lost-answer-error';
import {
  assertNoEmptyFile,
  fileNames,
  type UploadDeps,
  type UploadedFiles,
} from './uploaded-files';
import type { PaperclipCommand } from './work-delivery';
import { replyKeyOf } from './reply-key';

type SentPlan = Exclude<ReplyPlan, { kind: 'refused' }>;

export interface ReplyDeps extends UploadDeps {
  readonly uploads: UploadedFiles;
}

const readWithIssueLast = async (
  { reads }: UploadDeps,
  ref: PaperclipWorkRef,
): Promise<PaperclipTask> => {
  const task = await readTask(reads, ref);
  return { ...task, issue: await reads.issue(ref.issueId) };
};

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

const withStoredFiles = (error: unknown, stored: readonly AgentWorkUpload[]): unknown => {
  const isPlain = error instanceof AgentSourceError && !(error instanceof LostAnswerError);
  if (!isPlain || stored.length === 0) {
    return error;
  }
  const message = `${error.message} Na úlohe už zostalo: ${fileNames(stored)}.`;
  return error instanceof AgentWorkError
    ? new AgentWorkError(error.reason, message, { cause: error })
    : new AgentSourceError(error.status, message, { cause: error });
};

export const replyCommand = (
  { ref, text, files, requestKey, replyKey, repeated = false }: AgentWorkReplyOf<'paperclip'>,
  deps: ReplyDeps,
): PaperclipCommand<null> => {
  const { reads, writes, uploads } = deps;
  const currentPlan = async () => expectedPlan(await readWithIssueLast(deps, ref), replyKey);

  const deliver = async (onStored: (file: AgentWorkUpload) => void): Promise<void> => {
    const first = await currentPlan();
    const attachmentIds = await uploads.store(deps, {
      companyId: ref.companyId,
      issueId: ref.issueId,
      isContinued: repeated,
      files,
      consequence: 'Správa sa neodoslala.',
      assertWanted: async () => {
        await currentPlan();
      },
      onStored,
    });
    const plan = files.length === 0 ? first : await currentPlan();
    const comment = {
      text: text.trim() === '' ? fileNames(files) : text,
      requestKey,
      attachmentIds,
    };
    if (plan.kind === 'conversation') {
      await writes.say(ref.issueId, comment);
      return;
    }
    await writes.change(ref.issueId, plan.change, comment);
  };

  return {
    send: async () => {
      const stored: AgentWorkUpload[] = [];
      assertNoEmptyFile(files);
      try {
        await deliver((file) => stored.push(file));
      } catch (error) {
        throw withStoredFiles(error, stored);
      }
      uploads.forget(ref.issueId);
      return null;
    },
    landed: async (search) =>
      (await hasOwnerComment(reads, ref.issueId, requestKey, search)) ? { value: null } : null,
  };
};
