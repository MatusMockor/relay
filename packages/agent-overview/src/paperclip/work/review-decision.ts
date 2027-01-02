import { unsupportedWork } from '../../work/agent-work-error';
import type { DecisionContext, DecisionHandler } from './decision-handler';
import { hasOwnerComment, hasOwnerNote } from './owner-comment';
import type { PaperclipTask } from './paperclip-task';
import { refused } from './paperclip-work-refusal';
import type { OwnerComment } from './paperclip-work-writes';
import { planReturn } from './reply-plan';
import { isMyStage, isStalledReview, STAGE_APPROVAL } from './task-stage';

const ACCEPTED_STATUSES = new Set(['done', 'in_review']);

const commentOf = (text: string, requestKey: string): OwnerComment => ({
  text,
  requestKey,
  attachmentIds: [],
});

const approve = async (
  { input, writes }: DecisionContext,
  task: PaperclipTask,
  note: string | null,
): Promise<void> => {
  const { issueId } = input.ref;
  if (isStalledReview(task)) {
    await writes.approveStalled(issueId, note);
    return;
  }
  const text = note ?? (isMyStage(task) ? STAGE_APPROVAL : null);
  const { status } = await writes.change(
    issueId,
    { status: 'done' },
    text === null ? undefined : commentOf(text, input.requestKey),
  );
  if (!ACCEPTED_STATUSES.has(status)) {
    throw refused('Paperclip úlohu neuzavrel. Pozri si jej stav.');
  }
};

const sendBack = async (
  { input, writes }: DecisionContext,
  task: PaperclipTask,
  note: string,
): Promise<void> => {
  const plan = planReturn(task);
  if (plan.kind === 'refused') {
    throw refused(plan.reason);
  }
  if (plan.kind === 'conversation') {
    throw unsupportedWork();
  }
  await writes.change(input.ref.issueId, plan.change, commentOf(note, input.requestKey));
};

export const reviewDecision: DecisionHandler = {
  prefix: 'review:',
  send: async (context, task) => {
    const { decision } = context.input;
    if (decision.kind === 'approve') {
      await approve(context, task, decision.note?.trim() ? decision.note : null);
      return;
    }
    if (decision.kind === 'return') {
      await sendBack(context, task, decision.note);
      return;
    }
    throw unsupportedWork();
  },
  landed: async ({ input, reads }, search) => {
    if (await hasOwnerComment(reads, input.ref.issueId, input.requestKey, search)) {
      return true;
    }
    const { status } = await reads.issue(input.ref.issueId);
    if (input.decision.kind !== 'approve' || status !== 'done') {
      return false;
    }
    const { note } = input.decision;
    return !note?.trim() || hasOwnerNote(reads, input.ref.issueId, note, search);
  },
};
