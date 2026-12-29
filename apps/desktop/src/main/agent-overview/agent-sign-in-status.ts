import type { HermesCredentials, T3Credentials } from '@relay/agent-overview';
import type {
  AgentOverview,
  AgentOverviewConfig,
  AgentOverviewSetup,
  AgentSignInState,
  AgentSignInStatus,
  SignInAgentSource,
} from '@relay/shared/domain';

export interface AgentSignInFacts {
  readonly config: AgentOverviewConfig;
  readonly t3: T3Credentials | null;
  readonly hermes: HermesCredentials | null;
  readonly overview: AgentOverview;
  readonly now: Date;
}

const SIGNED_OUT: AgentSignInState = { status: 'signedOut', expiresAt: null };

const statusOf = (isExpired: boolean): AgentSignInStatus => (isExpired ? 'expired' : 'signedIn');

const isRefused = (overview: AgentOverview, kind: SignInAgentSource): boolean =>
  overview.some(({ source, status }) => source === kind && status === 'signInRequired');

const t3State = ({ config, t3, overview, now }: AgentSignInFacts): AgentSignInState => {
  if (t3 === null || t3.mcpUrl !== config.t3?.mcpUrl) {
    return SIGNED_OUT;
  }
  const isPast = Date.parse(t3.expiresAt) <= now.getTime();
  return { status: statusOf(isPast || isRefused(overview, 't3')), expiresAt: t3.expiresAt };
};

const hermesState = ({ config, hermes, overview }: AgentSignInFacts): AgentSignInState => {
  if (hermes === null || hermes.baseUrl !== config.hermes?.baseUrl) {
    return SIGNED_OUT;
  }
  return { status: statusOf(isRefused(overview, 'hermes')), expiresAt: null };
};

export const signInStates = (facts: AgentSignInFacts): AgentOverviewSetup['signIn'] => ({
  t3: t3State(facts),
  hermes: hermesState(facts),
});
