import { describeError } from '@relay/client';
import type { AgentSourceKind, AgentWorkSourceKind, AgentWorkTargets } from '@relay/shared';
import { SOURCE_NAME } from '../../agents/source-meta';
import type { SourceReport } from '../../connect/source-report';

export type Availability =
  | { readonly kind: 'ready' }
  | { readonly kind: 'loading' }
  | { readonly kind: 'missing' }
  | { readonly kind: 'signIn'; readonly message: string }
  | { readonly kind: 'offline'; readonly message: string };

interface TargetsAnswer {
  readonly data: AgentWorkTargets | undefined;
  readonly error: unknown;
}

export const READY: Availability = { kind: 'ready' };
export const LOADING: Availability = { kind: 'loading' };
export const MISSING: Availability = { kind: 'missing' };

const problemOf = (
  source: AgentWorkSourceKind,
  { problems }: AgentWorkTargets,
): Availability | null => {
  const problem = problems?.[source];
  if (problem === undefined) {
    return null;
  }
  const { code, message } = problem;
  if (code === 'signInRequired') {
    return { kind: 'signIn', message };
  }
  return code === 'offline' ? { kind: 'offline', message } : MISSING;
};

export const agentAvailability = (
  source: AgentWorkSourceKind,
  report: SourceReport,
  { data, error }: TargetsAnswer,
): Availability => {
  if (report === 'missing' || report === 'unavailable') {
    return MISSING;
  }
  if (report === 'failed') {
    return { kind: 'offline', message: `Stav zdroja ${SOURCE_NAME[source]} sa nepodarilo zistiť.` };
  }
  if (report === 'loading') {
    return LOADING;
  }
  if (error !== null) {
    return { kind: 'offline', message: describeError(error) };
  }
  if (data === undefined) {
    return LOADING;
  }
  return problemOf(source, data) ?? (data[source] === null ? MISSING : READY);
};

const USES: Readonly<Record<AgentSourceKind, string>> = {
  hermes: 'Rozhovor',
  paperclip: 'Úloha pre agenta',
  t3: 'Programovanie',
};

export const tileText = (source: AgentSourceKind, { kind }: Availability): string => {
  const texts: Readonly<Record<Availability['kind'], string>> = {
    ready: USES[source],
    loading: USES[source],
    missing: 'Pripojiť',
    signIn: 'Treba sa prihlásiť',
    offline: 'Nedostupné',
  };
  return texts[kind];
};
