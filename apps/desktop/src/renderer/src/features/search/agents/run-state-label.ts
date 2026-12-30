import type { AgentRunState } from '@relay/shared';

export const RUN_STATE_LABEL: Readonly<Record<AgentRunState, string>> = {
  needsMe: 'Čaká na teba',
  failed: 'Zlyhalo',
  working: 'Pracuje',
  done: 'Dokončené',
};
