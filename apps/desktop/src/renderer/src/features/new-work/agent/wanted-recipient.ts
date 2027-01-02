import type { AgentWorkSourceKind, PaperclipWorkTarget } from '@relay/shared';
import type { NewWorkRequest } from '../open-new-work';
import type { LastChoice } from '../state/last-choice';
import type { AgentAttempt } from '../state/new-work-draft';

export interface WantedRecipient {
  readonly profile: string | null;
  readonly companyId: string | null;
  readonly agentIn: (companyId: string) => string | null;
}

export const sentTo = (attempt: AgentAttempt): WantedRecipient =>
  attempt.source === 'hermes'
    ? { profile: attempt.profile, companyId: null, agentIn: () => null }
    : { profile: null, companyId: attempt.companyId, agentIn: () => attempt.agentId };

export const namesRecipient = (
  source: AgentWorkSourceKind,
  asked: NewWorkRequest | null,
): asked is NewWorkRequest => {
  if (asked?.source !== source) {
    return false;
  }
  return source === 'hermes'
    ? asked.profile !== undefined
    : asked.companyId !== undefined || asked.agentId !== undefined;
};

export const askedFor = (
  asked: NewWorkRequest,
  last: LastChoice,
  companies: readonly PaperclipWorkTarget[],
): WantedRecipient => {
  const { agentId } = asked;
  const home = companies.find(({ agents }) => agents.some(({ id }) => id === agentId));
  const companyId = asked.companyId ?? home?.companyId ?? last.companyId;
  return {
    profile: asked.profile ?? last.profile,
    companyId,
    agentIn: (id) => (id === companyId ? agentId : undefined) ?? last.agents[id] ?? null,
  };
};

export const lastWanted = ({ profile, companyId, agents }: LastChoice): WantedRecipient => ({
  profile,
  companyId,
  agentIn: (id) => agents[id] ?? null,
});
