import type { AgentSourceKind } from '@relay/shared';

export interface SearchSources {
  readonly mail: boolean;
  readonly chat: boolean;
  readonly discord: boolean;
  readonly agents: readonly AgentSourceKind[];
}

export const searchesBeyondMail = ({ chat, discord, agents }: SearchSources): boolean =>
  chat || discord || agents.length > 0;
