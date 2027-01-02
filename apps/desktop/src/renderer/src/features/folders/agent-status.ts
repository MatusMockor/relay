import type { AgentOverview, AgentSourceKind, AgentSourceStatus } from '@relay/shared';
import type { StatusTone } from '@relay/ui';
import { type AgentAttention, agentAttention } from '../agents/agent-attention';

export interface AgentStatus {
  readonly tone: StatusTone;
  readonly short: string;
  readonly full: string;
}

const ATTENTION: Readonly<Record<AgentAttention, AgentStatus>> = {
  needsMe: { tone: 'warn', short: 'Čaká na teba', full: 'Čaká na teba' },
  failed: { tone: 'bad', short: 'Zlyhalo', full: 'Úloha zlyhala' },
  working: { tone: 'busy', short: 'Pracuje', full: 'Pracuje' },
};

const TROUBLE: Readonly<Record<Exclude<AgentSourceStatus, 'ok'>, AgentStatus>> = {
  offline: { tone: 'off', short: 'Offline', full: 'Nedostupné' },
  signInRequired: { tone: 'warn', short: 'Prihlásiť', full: 'Treba sa prihlásiť' },
  notConfigured: { tone: 'off', short: 'Nastaviť', full: 'Nenastavené' },
};

export const agentStatusOf = (
  overview: AgentOverview,
  source: AgentSourceKind,
): AgentStatus | null => {
  const attention = agentAttention(overview, source);
  if (attention !== null) {
    return ATTENTION[attention];
  }
  const status = overview.find((snapshot) => snapshot.source === source)?.status ?? 'ok';
  return status === 'ok' ? null : TROUBLE[status];
};
