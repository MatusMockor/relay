import type { AgentWorkDecision, AgentWorkRequest } from '@relay/shared/domain';
import { unsupportedWork } from '../../work/agent-work-error';
import { approvalDecision } from './approval-decision';
import type { DecisionContext, DecisionHandler } from './decision-handler';
import { interactionDecision } from './interaction-decision';
import { changed, refused } from './paperclip-work-refusal';
import { reviewDecision } from './review-decision';
import { readTask } from './task-reader';
import { toRequests } from './task-requests';
import type { PaperclipCommand } from './work-delivery';

const HANDLERS: readonly DecisionHandler[] = [
  reviewDecision,
  interactionDecision,
  approvalDecision,
];

const ALLOWED: Readonly<Record<AgentWorkRequest['kind'], readonly AgentWorkDecision['kind'][]>> = {
  review: ['approve', 'return'],
  permission: ['allowOnce', 'deny'],
  question: ['answer'],
  confirmation: ['accept', 'reject'],
  elsewhere: [],
};

const assertFits = (request: AgentWorkRequest | undefined, decision: AgentWorkDecision): void => {
  if (request === undefined) {
    throw changed('Úloha sa medzitým zmenila a nič sa neodoslalo. Pozri si ju znova.');
  }
  if (!ALLOWED[request.kind].includes(decision.kind)) {
    throw unsupportedWork();
  }
  if (request.kind !== 'confirmation' || decision.kind !== 'reject') {
    return;
  }
  if (request.rejectNeedsReason && !decision.reason?.trim()) {
    throw refused('Napíš dôvod, agent ho potrebuje.');
  }
};

export const decideCommand = (context: DecisionContext): PaperclipCommand<null> => {
  const { input, reads } = context;
  const handler = HANDLERS.find(({ prefix }) => input.requestId.startsWith(prefix));
  if (handler === undefined) {
    throw unsupportedWork();
  }
  return {
    send: async () => {
      const task = await readTask(reads, input.ref);
      assertFits(
        toRequests(task).find(({ id }) => id === input.requestId),
        input.decision,
      );
      await handler.send(context, task);
      return null;
    },
    landed: async (search) => ((await handler.landed(context, search)) ? { value: null } : null),
  };
};
