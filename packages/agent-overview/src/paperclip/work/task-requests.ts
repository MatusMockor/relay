import { createHash } from 'node:crypto';
import type { AgentWorkRequest } from '@relay/shared/domain';
import { z } from 'zod';
import { isClosed, type PaperclipTask } from './paperclip-task';
import type { PaperclipApproval, PaperclipInteraction } from './paperclip-work-schemas';
import { responsibleAgentOf } from './responsible-agent';
import { isMyReview, isMyStage, isStalledReview, STAGE_APPROVAL } from './task-stage';
import { ToolActionSchema, toolCommand, toolNotes } from './tool-permission';

const LabelSchema = z.string().nullish();

const ConfirmationSchema = z.object({
  prompt: z.string(),
  detailsMarkdown: z.string().nullish(),
  acceptLabel: LabelSchema,
  rejectLabel: LabelSchema,
  rejectRequiresReason: z.boolean().optional(),
  toolAction: ToolActionSchema.optional(),
  secretProposal: z.unknown().optional(),
});

export const QuestionsSchema = z.object({
  questions: z
    .array(
      z.object({
        id: z.string().min(1),
        prompt: z.string(),
        helpText: z.string().nullish(),
        selectionMode: z.string().nullish(),
        allowOther: z.boolean().nullish(),
        options: z
          .array(
            z.object({
              id: z.string().min(1),
              label: z.string(),
              description: z.string().nullish(),
              freeText: z.boolean().nullish(),
            }),
          )
          .default([]),
      }),
    )
    .min(1),
});
export type PaperclipQuestion = z.infer<typeof QuestionsSchema>['questions'][number];

const BoardApprovalSchema = z.object({
  title: z.string(),
  summary: z.string().nullish(),
  recommendedAction: z.string().nullish(),
  nextActionOnApproval: z.string().nullish(),
  proposedComment: z.string().nullish(),
  risks: z.array(z.string()).nullish(),
});

const paragraphs = (...parts: readonly (string | null | undefined)[]): string =>
  parts.filter((part) => part?.trim()).join('\n\n');

const labelled = (label: string, text: string | null | undefined): string | null =>
  text?.trim() ? `${label}: ${text}` : null;

const elsewhere = (id: string, title: string | null | undefined): AgentWorkRequest => ({
  kind: 'elsewhere',
  id,
  text: title?.trim() ?? '',
});

const confirmation = (id: string, interaction: PaperclipInteraction): AgentWorkRequest => {
  const { data } = ConfirmationSchema.safeParse(interaction.payload);
  if (data === undefined || data.secretProposal !== undefined || interaction.acceptanceBlocker) {
    return elsewhere(id, data?.prompt ?? interaction.title);
  }
  if (data.toolAction !== undefined && data.rejectRequiresReason === true) {
    return elsewhere(id, data.prompt);
  }
  if (data.toolAction !== undefined) {
    return {
      kind: 'permission',
      id,
      text: paragraphs(data.prompt, data.detailsMarkdown, ...toolNotes(data.toolAction)),
      command: toolCommand(data.toolAction),
    };
  }
  return {
    kind: 'confirmation',
    id,
    text: paragraphs(data.prompt, data.detailsMarkdown),
    acceptLabel: data.acceptLabel ?? null,
    rejectLabel: data.rejectLabel ?? null,
    rejectNeedsReason: data.rejectRequiresReason === true,
  };
};

const optionNotes = ({ options }: PaperclipQuestion): string =>
  options
    .filter(({ description }) => description?.trim())
    .map(({ label, description }) => `- ${label}: ${description ?? ''}`)
    .join('\n');

export const takesText = ({ allowOther, options }: PaperclipQuestion): boolean =>
  allowOther === true || options.length === 0 || options.some(({ freeText }) => freeText === true);

const question = (id: string, interaction: PaperclipInteraction): AgentWorkRequest => {
  const [only, ...others] = QuestionsSchema.safeParse(interaction.payload).data?.questions ?? [];
  if (only === undefined || others.length > 0) {
    return elsewhere(id, interaction.title ?? only?.prompt);
  }
  return {
    kind: 'question',
    id,
    text: paragraphs(only.prompt, only.helpText, optionNotes(only)),
    options: only.options.map((option) => ({ id: option.id, label: option.label })),
    allowsText: takesText(only),
    multiple: only.selectionMode === 'multi',
  };
};

const INTERACTIONS: Readonly<
  Record<string, (id: string, interaction: PaperclipInteraction) => AgentWorkRequest>
> = { request_confirmation: confirmation, ask_user_questions: question };

export const interactionRequestId = (interactionId: string): string =>
  `interaction:${interactionId}`;

const toInteractionRequest = (interaction: PaperclipInteraction): AgentWorkRequest => {
  const id = interactionRequestId(interaction.id);
  return INTERACTIONS[interaction.kind]?.(id, interaction) ?? elsewhere(id, interaction.title);
};

export const approvalRequestId = ({ id, updatedAt }: PaperclipApproval): string =>
  `approval:${id}:${String(Date.parse(updatedAt))}`;

const toApprovalRequest = (approval: PaperclipApproval): AgentWorkRequest => {
  const id = approvalRequestId(approval);
  const { data } = BoardApprovalSchema.safeParse(approval.payload);
  if (approval.type !== 'request_board_approval' || data === undefined) {
    return elsewhere(id, data?.title);
  }
  return {
    kind: 'confirmation',
    id,
    text: paragraphs(
      data.title,
      data.summary,
      labelled('Odporúčanie', data.recommendedAction),
      labelled('Po schválení', data.nextActionOnApproval),
      data.risks?.length ? `Riziká:\n${data.risks.map((risk) => `- ${risk}`).join('\n')}` : null,
      labelled('Navrhovaný komentár', data.proposedComment),
    ),
    acceptLabel: null,
    rejectLabel: null,
    rejectNeedsReason: false,
  };
};

const returnRecipient = (task: PaperclipTask): string | null => {
  if (isMyStage(task)) {
    return task.issue.executionState?.returnAssignee?.agentId ?? null;
  }
  const responsible = responsibleAgentOf(task);
  return responsible.kind === 'known' ? responsible.agent.id : responsible.kind;
};

const stageType = ({ executionPolicy, executionState }: PaperclipTask['issue']): string | null => {
  const stageId = executionState?.currentStageId ?? null;
  const stage = executionPolicy?.stages?.find(({ id }) => id === stageId);
  return stageId === null ? null : (stage?.type ?? null);
};

export const reviewRequestId = (task: PaperclipTask): string => {
  const { issue, comments, documents, attachments } = task;
  const seen = JSON.stringify([
    isStalledReview(task),
    isMyStage(task),
    returnRecipient(task),
    issue.status,
    issue.title,
    issue.description,
    issue.assigneeAgentId,
    issue.assigneeUserId,
    issue.executionState?.currentStageId,
    stageType(issue),
    comments.map(({ id, updatedAt, deletedAt }) => [id, updatedAt, deletedAt]),
    documents.map(({ id, latestRevisionId, updatedAt }) => [id, latestRevisionId, updatedAt]),
    attachments.map(({ id }) => id),
  ]);
  return `review:${createHash('sha256').update(seen).digest('hex')}`;
};

const review = (task: PaperclipTask): AgentWorkRequest => {
  const request = { kind: 'review' as const, id: reviewRequestId(task) };
  return isMyStage(task) && !isStalledReview(task)
    ? { ...request, note: `Pri schválení sa k úlohe pridá tvoj komentár „${STAGE_APPROVAL}“` }
    : request;
};

export const toRequests = (task: PaperclipTask): AgentWorkRequest[] => {
  if (isClosed(task.issue)) {
    return [];
  }
  return [
    ...task.interactions.filter(({ status }) => status === 'pending').map(toInteractionRequest),
    ...task.approvals.filter(({ status }) => status === 'pending').map(toApprovalRequest),
    ...task.decisions.open.map(({ id, title }) => elsewhere(`decision:${id}`, title)),
    ...(isMyReview(task) ? [review(task)] : []),
  ];
};
