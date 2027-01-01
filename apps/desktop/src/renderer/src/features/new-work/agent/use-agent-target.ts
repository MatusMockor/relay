import type {
  AgentWorkSourceKind,
  AgentWorkTargets,
  HermesWorkTarget,
  PaperclipWorkTarget,
} from '@relay/shared';
import { useLastChoice } from '../state/last-choice';
import type { AgentAttempt } from '../state/new-work-draft';
import { useNewWorkStore } from '../state/new-work-store';
import type { AgentTarget } from './start-agent-work';

type WorkAgentOption = PaperclipWorkTarget['agents'][number];

export interface AgentTargetChoice {
  readonly profiles: readonly HermesWorkTarget[];
  readonly profile: HermesWorkTarget | null;
  readonly companies: readonly PaperclipWorkTarget[];
  readonly company: PaperclipWorkTarget | null;
  readonly agent: WorkAgentOption | null;
  readonly target: AgentTarget | null;
}

interface Wanted {
  readonly profile: string | null;
  readonly companyId: string | null;
  readonly agentId: string | null;
}

const sentTo = (attempt: AgentAttempt): Wanted =>
  attempt.source === 'hermes'
    ? { profile: attempt.profile, companyId: null, agentId: null }
    : { profile: null, companyId: attempt.companyId, agentId: attempt.agentId };

const targetOf = (
  source: AgentWorkSourceKind,
  { profile, company, agent }: Pick<AgentTargetChoice, 'profile' | 'company' | 'agent'>,
): AgentTarget | null => {
  if (source === 'hermes') {
    return profile === null ? null : { source, profile: profile.profile };
  }
  return company === null || agent === null
    ? null
    : { source, companyId: company.companyId, agentId: agent.id };
};

export const useAgentTarget = (
  source: AgentWorkSourceKind,
  targets: AgentWorkTargets | undefined,
): AgentTargetChoice => {
  const last = useLastChoice();
  const attempt = useNewWorkStore((state) => state.attempt);
  const sent = attempt === null || attempt.source === 't3' ? null : sentTo(attempt);
  const profiles = targets?.hermes ?? [];
  const companies = targets?.paperclip ?? [];
  const wantedProfile = sent?.profile ?? last.profile;
  const wantedCompany = sent?.companyId ?? last.companyId;
  const profile = profiles.find((item) => item.profile === wantedProfile) ?? profiles[0] ?? null;
  const company =
    companies.find(({ companyId }) => companyId === wantedCompany) ?? companies[0] ?? null;
  const wantedAgent = sent?.agentId ?? last.agents[company?.companyId ?? ''];
  const agents = company?.agents ?? [];
  const agent =
    agents.find(({ id }) => id === wantedAgent) ??
    agents.find(({ paused }) => !paused) ??
    agents[0] ??
    null;
  return {
    profiles,
    profile,
    companies,
    company,
    agent,
    target: targetOf(source, { profile, company, agent }),
  };
};
