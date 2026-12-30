import type { AgentSourceSnapshot, ChatConnection, MailAccount } from '@relay/shared';
import type { StatusTone } from '@relay/ui';
import { CHAT_SILENT_TEXT } from '../sources/use-chat-outage';
import type { SourceReport } from './source-report';

export type SourceStateKind = SourceReport | 'problem' | 'checking';

export interface SourceState {
  readonly kind: SourceStateKind;
  readonly tone: StatusTone;
  readonly label: string;
  readonly reason: string | null;
}

const state = (
  kind: SourceStateKind,
  tone: StatusTone,
  label: string,
  reason: string | null = null,
): SourceState => ({ kind, tone, label, reason });

export const CONNECTED = state('connected', 'ok', 'Pripojené');

const CHECKING = state('checking', 'busy', 'Overujem…');

const problem = (label: string, reason: string): SourceState =>
  state('problem', 'bad', label, reason);

const failed = state('failed', 'bad', 'Stav je neznámy', 'Stav sa nepodarilo zistiť.');

export const plainState = (
  report: Exclude<SourceReport, 'connected'>,
  unavailable: string,
): SourceState => {
  const states: Readonly<Record<typeof report, SourceState>> = {
    missing: state('missing', 'off', 'Nepripojené'),
    loading: state('loading', 'busy', 'Načítavam…'),
    failed,
    unavailable: state('unavailable', 'off', 'Nedostupné', unavailable),
  };
  return states[report];
};

export const slackState = (connections: readonly ChatConnection[]): SourceState => {
  const broken = connections.find(({ status }) => status === 'error');
  if (broken !== undefined) {
    return problem(
      'Chyba',
      `${broken.workspaceName}: ${broken.lastError ?? 'Slack neodpovedá. Pripoj ho znova.'}`,
    );
  }
  const isConnecting = connections.some(({ status }) => status === 'connecting');
  if (isConnecting) {
    return state('checking', 'busy', 'Pripája sa…');
  }
  const silent = connections.find(({ liveSilent }) => liveSilent === true);
  return silent === undefined
    ? CONNECTED
    : state('problem', 'warn', 'Správy meškajú', `${silent.workspaceName}: ${CHAT_SILENT_TEXT}`);
};

export const mailState = (accounts: readonly MailAccount[]): SourceState => {
  const broken = accounts.find(({ status }) => status === 'error' || status === 'disconnected');
  if (broken === undefined) {
    return CONNECTED;
  }
  return problem('Chyba', `${broken.displayName}: ${broken.lastError ?? 'Účet nie je pripojený.'}`);
};

export const agentState = (
  snapshot: AgentSourceSnapshot | undefined,
  isUnreadable: boolean,
): SourceState => {
  if (snapshot === undefined) {
    return isUnreadable ? failed : CHECKING;
  }
  const states: Readonly<Record<AgentSourceSnapshot['status'], SourceState>> = {
    ok: CONNECTED,
    offline: problem('Nedostupné', snapshot.detail ?? 'Služba neodpovedá.'),
    signInRequired: problem('Treba sa prihlásiť', snapshot.detail ?? 'Prihlásenie už neplatí.'),
    notConfigured: CHECKING,
  };
  return states[snapshot.status];
};
