import type { AgentWorkDecision } from '@relay/shared/domain';
import { z } from 'zod';
import { unsupportedWork } from '../../work/agent-work-error';
import type { DecisionHandler } from './decision-handler';
import type { PaperclipInteraction } from './paperclip-work-schemas';
import { changed, refused } from './paperclip-work-refusal';
import type { InteractionAnswer } from './paperclip-work-writes';
import {
  interactionRequestId,
  type PaperclipQuestion,
  QuestionsSchema,
  takesText,
} from './task-requests';

const REASON_LIMIT = 4_000;
const GONE = new Set(['expired', 'cancelled', 'failed']);

const OUTCOMES: Readonly<Partial<Record<AgentWorkDecision['kind'], string>>> = {
  accept: 'accepted',
  allowOnce: 'accepted',
  reject: 'rejected',
  deny: 'rejected',
  answer: 'answered',
};

const StoredAnswersSchema = z.object({
  answers: z.array(
    z.object({
      questionId: z.string(),
      optionIds: z.array(z.string()),
      otherText: z.string().nullish(),
    }),
  ),
});

const StoredRejectionSchema = z.object({ reason: z.string().nullish() });

const reject = (reason: string | undefined): InteractionAnswer => {
  const given = reason?.trim() ?? '';
  if (given.length > REASON_LIMIT) {
    throw refused('Dôvod je príliš dlhý, Paperclip prijme najviac 4000 znakov.');
  }
  return given === '' ? { action: 'reject' } : { action: 'reject', reason: given };
};

const chosenOptions = (
  question: PaperclipQuestion,
  optionIds: readonly string[],
  text: string,
): readonly string[] => {
  const ownAnswer = question.options.find(({ freeText }) => freeText === true);
  if (text === '' || ownAnswer === undefined || optionIds.includes(ownAnswer.id)) {
    return optionIds;
  }
  return [...optionIds, ownAnswer.id];
};

const respond = (
  question: PaperclipQuestion | undefined,
  { optionIds, text }: Extract<AgentWorkDecision, { kind: 'answer' }>,
): InteractionAnswer => {
  const otherText = text?.trim() ?? '';
  if (question === undefined) {
    throw unsupportedWork();
  }
  if (optionIds.length === 0 && otherText === '') {
    throw refused('Vyber odpoveď.');
  }
  if (otherText !== '' && !takesText(question)) {
    throw refused('Na túto otázku sa dá odpovedať len výberom z možností.');
  }
  const chosen = chosenOptions(question, optionIds, otherText);
  if (question.selectionMode !== 'multi' && chosen.length > 1) {
    throw refused('Vyber len jednu možnosť.');
  }
  return {
    action: 'respond',
    questionId: question.id,
    optionIds: chosen,
    ...(otherText === '' ? {} : { otherText }),
  };
};

const answerOf = (
  decision: AgentWorkDecision,
  interaction: PaperclipInteraction,
): InteractionAnswer => {
  if (decision.kind === 'answer') {
    return respond(QuestionsSchema.safeParse(interaction.payload).data?.questions.at(0), decision);
  }
  if (decision.kind === 'accept' || decision.kind === 'allowOnce') {
    return { action: 'accept' };
  }
  if (decision.kind === 'reject') {
    return reject(decision.reason);
  }
  if (decision.kind === 'deny') {
    return { action: 'reject' };
  }
  throw unsupportedWork();
};

const answerKey = (optionIds: readonly string[], otherText: string | null | undefined): string =>
  JSON.stringify([[...new Set(optionIds)].sort(), otherText ?? '']);

const holdsMyReason = (reason: string | undefined, { result }: PaperclipInteraction): boolean => {
  const stored = StoredRejectionSchema.safeParse(result).data?.reason;
  return (stored || null) === (reason?.trim() || null);
};

const holdsMyAnswer = (decision: AgentWorkDecision, interaction: PaperclipInteraction): boolean => {
  if (decision.kind === 'reject') {
    return holdsMyReason(decision.reason, interaction);
  }
  if (decision.kind !== 'answer') {
    return true;
  }
  const mine = answerOf(decision, interaction);
  const stored = StoredAnswersSchema.safeParse(interaction.result).data?.answers.at(0);
  return (
    mine.action === 'respond' &&
    stored !== undefined &&
    answerKey(stored.optionIds, stored.otherText) === answerKey(mine.optionIds, mine.otherText)
  );
};

export const interactionDecision: DecisionHandler = {
  prefix: interactionRequestId(''),
  send: async ({ input, writes }, task) => {
    const interaction = task.interactions.find(
      ({ id }) => interactionRequestId(id) === input.requestId,
    );
    if (interaction === undefined) {
      throw unsupportedWork();
    }
    const { status } = await writes.answer(
      input.ref.issueId,
      interaction.id,
      answerOf(input.decision, interaction),
    );
    if (GONE.has(status)) {
      throw changed('Otázka už neplatí, agent ju medzitým nahradil.');
    }
  },
  landed: async ({ input, reads }) =>
    (await reads.interactions(input.ref.issueId)).some(
      (interaction) =>
        interactionRequestId(interaction.id) === input.requestId &&
        interaction.status === OUTCOMES[input.decision.kind] &&
        holdsMyAnswer(input.decision, interaction),
    ),
};
