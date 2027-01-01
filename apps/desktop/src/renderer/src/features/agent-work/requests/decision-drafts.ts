import { AgentWorkDecisionSchema } from '@relay/shared';
import { z } from 'zod';
import { type DraftStorage, localDrafts } from '../../messenger/state/keyed-drafts';

const DECISIONS_KEY = 'relay.agent-work.decisions';

const DecisionAttemptSchema = z.object({
  requestKey: z.uuid(),
  decision: AgentWorkDecisionSchema,
});
export type DecisionAttempt = Readonly<z.infer<typeof DecisionAttemptSchema>>;

const DecisionDraftSchema = z.record(z.string().max(512), DecisionAttemptSchema);
export type DecisionDraft = Readonly<z.infer<typeof DecisionDraftSchema>>;

export const localDecisions: DraftStorage<DecisionDraft> = localDrafts(
  DECISIONS_KEY,
  DecisionDraftSchema,
);
