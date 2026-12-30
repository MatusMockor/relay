import type { AgentOverviewSetup, AgentSourceKind } from '@relay/shared';

export const isAgentSourceConnected = (
  { config, signIn }: AgentOverviewSetup,
  source: AgentSourceKind,
): boolean => {
  if (config[source] === null) {
    return false;
  }
  return source === 'paperclip' || signIn[source].status !== 'signedOut';
};
