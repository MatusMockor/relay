import type { AgentSourceKind, AgentSourceStatus } from '@relay/shared';
import type { StatusTone } from '@relay/ui';

export const SOURCE_NAME: Readonly<Record<AgentSourceKind, string>> = {
  t3: 'T3 Code',
  hermes: 'Hermes',
  paperclip: 'Paperclip',
};

export interface SourceStatusMeta {
  readonly tone: StatusTone;
  readonly label: string;
  readonly action: string | null;
}

export const SOURCE_STATUS: Readonly<Record<AgentSourceStatus, SourceStatusMeta>> = {
  ok: { tone: 'ok', label: 'Pripojené', action: null },
  offline: { tone: 'bad', label: 'Nedostupné', action: null },
  signInRequired: { tone: 'warn', label: 'Treba sa prihlásiť', action: 'Prihlásiť' },
  notConfigured: { tone: 'off', label: 'Nenastavené', action: 'Nastaviť' },
};
