import type { AgentRunState, AgentSourceKind, AgentSourceStatus } from '@relay/shared';
import type { StatusTone } from '@relay/ui';

export const SOURCE_NAME: Readonly<Record<AgentSourceKind, string>> = {
  t3: 'T3 Code',
  hermes: 'Hermes',
  paperclip: 'Paperclip',
};

export const PROJECT_LABEL: Readonly<Record<AgentSourceKind, string>> = {
  t3: 'Projekt',
  hermes: 'Profil',
  paperclip: 'Organizácia',
};

export interface StatusMeta {
  readonly tone: StatusTone;
  readonly label: string;
}

export interface SourceStatusMeta extends StatusMeta {
  readonly action: string | null;
}

export const SOURCE_STATUS: Readonly<Record<AgentSourceStatus, SourceStatusMeta>> = {
  ok: { tone: 'ok', label: 'Pripojené', action: null },
  offline: { tone: 'bad', label: 'Nedostupné', action: null },
  signInRequired: { tone: 'warn', label: 'Treba sa prihlásiť', action: 'Prihlásiť' },
  notConfigured: { tone: 'off', label: 'Nepripojené', action: 'Pripojiť' },
};

export const RUN_STATE: Readonly<Record<AgentRunState, StatusMeta>> = {
  needsMe: { tone: 'warn', label: 'Čaká na teba' },
  failed: { tone: 'bad', label: 'Zlyhalo' },
  working: { tone: 'busy', label: 'Pracuje' },
  done: { tone: 'ok', label: 'Dokončené' },
};
