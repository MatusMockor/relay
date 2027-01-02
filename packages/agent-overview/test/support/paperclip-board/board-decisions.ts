import { z } from 'zod';
import {
  type BoardCall,
  type BoardInteraction,
  type BoardReply,
  type BoardRoute,
  fail,
  invalid,
  ok,
  storedLines,
} from './board-types';
import type { PaperclipBoard } from './paperclip-board';

const AcceptSchema = z.strictObject({ rememberAction: z.boolean().optional() });
const RejectSchema = z.object({ reason: z.string().trim().max(4_000).optional() });
const RespondSchema = z.object({
  answers: z
    .array(
      z.object({
        questionId: z.string().min(1),
        optionIds: z.array(z.string().min(1)),
        otherText: z.string().optional(),
      }),
    )
    .max(20),
});
const QuestionsSchema = z.object({
  questions: z.array(
    z.object({
      id: z.string(),
      selectionMode: z.string(),
      options: z.array(z.object({ id: z.string() })),
    }),
  ),
});
const DecisionSchema = z.object({ decisionNote: z.string().transform(storedLines).nullish() });

const LIVE = new Set(['queued', 'running']);

const respond = (interaction: BoardInteraction, json: unknown): BoardReply => {
  const { data: given } = RespondSchema.safeParse(json);
  const { data: asked } = QuestionsSchema.safeParse(interaction.payload);
  if (given === undefined || asked === undefined) {
    return invalid();
  }
  const isWrong = given.answers.some(({ questionId, optionIds }) => {
    const question = asked.questions.find(({ id }) => id === questionId);
    const known = question?.options.map(({ id }) => id) ?? [];
    const isTooMuch = question?.selectionMode === 'single' && optionIds.length > 1;
    return question === undefined || isTooMuch || optionIds.some((id) => !known.includes(id));
  });
  if (isWrong) {
    return fail(422, 'Invalid answer');
  }
  interaction.status = 'answered';
  interaction.result = given;
  return ok(interaction);
};

const reject = (interaction: BoardInteraction, json: unknown): BoardReply => {
  const { data } = RejectSchema.safeParse(json);
  if (data === undefined) {
    return invalid();
  }
  if (interaction.payload.rejectRequiresReason === true && !data.reason) {
    return fail(422, 'A decline reason is required for this confirmation');
  }
  interaction.status = 'rejected';
  interaction.result = { version: 1, outcome: 'rejected', reason: data.reason || null };
  return ok(interaction);
};

const accept = (interaction: BoardInteraction, json: unknown): BoardReply => {
  if (!AcceptSchema.safeParse(json).success) {
    return invalid();
  }
  interaction.status = 'accepted';
  interaction.result = json;
  return ok(interaction);
};

const RESOLUTIONS = { accept, reject, respond };

export const decisionRoutes = (board: PaperclipBoard): BoardRoute[] => {
  const resolve =
    (action: keyof typeof RESOLUTIONS) =>
    ({ ids, json }: BoardCall): BoardReply => {
      const interaction = board.interactions.find(
        ({ id, issueId }) => id === ids[1] && issueId === ids[0],
      );
      if (interaction === undefined) {
        return fail(404, 'Interaction not found');
      }
      if (interaction.status !== 'pending') {
        return fail(409, 'Interaction has already been resolved', 'interaction_already_resolved');
      }
      const reply = RESOLUTIONS[action](interaction, json);
      board.touch(interaction.issueId);
      return reply;
    };
  const decide =
    (status: 'approved' | 'rejected') =>
    ({ ids, json }: BoardCall): BoardReply => {
      const approval = board.approvals.find(({ id }) => id === ids[0]);
      const { data } = DecisionSchema.safeParse(json);
      if (data === undefined) {
        return invalid();
      }
      if (approval === undefined) {
        return fail(404, 'Approval not found');
      }
      if (approval.status === status) {
        return ok(approval);
      }
      if (approval.status !== 'pending') {
        return fail(422, 'Only pending approvals can be resolved');
      }
      approval.status = status;
      approval.decisionNote = data.decisionNote ?? null;
      approval.updatedAt = board.now();
      return ok(approval);
    };
  const interactionPath = (action: string) =>
    new RegExp(`^/api/issues/([^/]+)/interactions/([^/]+)/${action}$`);

  return [
    { method: 'POST', path: interactionPath('accept'), handle: resolve('accept') },
    { method: 'POST', path: interactionPath('reject'), handle: resolve('reject') },
    { method: 'POST', path: interactionPath('respond'), handle: resolve('respond') },
    {
      method: 'POST',
      path: /^\/api\/approvals\/([^/]+)\/approve$/,
      handle: decide('approved'),
    },
    {
      method: 'POST',
      path: /^\/api\/approvals\/([^/]+)\/reject$/,
      handle: decide('rejected'),
    },
    {
      method: 'POST',
      path: /^\/api\/heartbeat-runs\/([^/]+)\/cancel$/,
      handle: ({ ids }) => {
        const run = board.runs.find(({ id }) => id === ids[0]);
        if (run === undefined) {
          return fail(404, 'Heartbeat run not found');
        }
        if (LIVE.has(run.status)) {
          run.status = 'cancelled';
        }
        return ok(run);
      },
    },
    {
      method: 'POST',
      path: /^\/api\/agents\/([^/]+)\/resume$/,
      handle: ({ ids }) => {
        const agent = board.agents.find(({ id }) => id === ids[0]);
        if (agent === undefined) {
          return fail(404, 'Agent not found');
        }
        if (agent.status === 'terminated') {
          return fail(409, 'Cannot resume terminated agent');
        }
        agent.status = 'idle';
        return ok(agent);
      },
    },
  ];
};
