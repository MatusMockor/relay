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
  readonly sourceKey: string | null;
  readonly replaced: boolean;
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

const firstOf = <Item>(...groups: readonly (readonly Item[])[]): Item | null =>
  groups.flat()[0] ?? null;

const targetOf = (
  source: AgentWorkSourceKind,
  {
    profile,
    company,
    agent,
    sourceKey,
  }: Pick<AgentTargetChoice, 'profile' | 'company' | 'agent' | 'sourceKey'>,
): AgentTarget | null => {
  if (sourceKey === null) {
    return null;
  }
  if (source === 'hermes') {
    return profile === null ? null : { source, sourceKey, profile: profile.profile };
  }
  return company === null || agent === null
    ? null
    : { source, sourceKey, companyId: company.companyId, agentId: agent.id };
};

export const useAgentTarget = (
  source: AgentWorkSourceKind,
  targets: AgentWorkTargets | undefined,
): AgentTargetChoice => {
  const last = useLastChoice();
  const attempt = useNewWorkStore((state) => state.attempt);
  const sent = attempt === null || attempt.source === 't3' ? null : sentTo(attempt);
  const sourceKey = targets?.sourceKeys?.[source] ?? null;
  const shownFrom = attempt === null || attempt.source === 't3' ? null : attempt.sourceKey;
  const knownKey = shownFrom ?? last.sourceKeys[source] ?? null;
  const replaced = sourceKey !== null && knownKey !== null && sourceKey !== knownKey;
  const preselects = sent === null && !replaced;
  const profiles = targets?.hermes ?? [];
  const companies = targets?.paperclip ?? [];
  const wantedProfile = sent?.profile ?? last.profile;
  const wantedCompany = sent?.companyId ?? last.companyId;
  const profile = firstOf(
    replaced ? [] : profiles.filter((item) => item.profile === wantedProfile),
    preselects ? profiles : [],
  );
  const company = firstOf(
    replaced ? [] : companies.filter(({ companyId }) => companyId === wantedCompany),
    preselects ? companies : [],
  );
  const wantedAgent = sent?.agentId ?? last.agents[company?.companyId ?? ''];
  const agents = company?.agents ?? [];
  const agent = firstOf(
    agents.filter(({ id }) => id === wantedAgent),
    preselects ? [...agents.filter(({ paused }) => !paused), ...agents] : [],
  );
  return {
    profiles,
    profile,
    companies,
    company,
    agent,
    target: targetOf(source, { profile, company, agent, sourceKey }),
    sourceKey,
    replaced,
  };
};
