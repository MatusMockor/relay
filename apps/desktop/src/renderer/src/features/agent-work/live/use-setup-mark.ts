import type { AgentOverviewSetup, AgentWorkSourceKind } from '@relay/shared';
import { useMemo } from 'react';
import { useAgentOverviewClient } from '../../agents/use-agent-overview';
import { useAgentSetupQuery, useLoadedAgentSetup } from '../../agents/use-agent-setup-query';

export interface SetupMark {
  readonly connection: string;
  readonly signIn: AgentOverviewSetup['signIn']['hermes']['status'] | null;
}

export const isOtherSetup = (known: SetupMark, current: SetupMark): boolean =>
  known.connection !== current.connection ||
  (known.signIn !== current.signIn && current.signIn !== 'expired');

const markOf = (setup: AgentOverviewSetup, source: AgentWorkSourceKind): SetupMark => ({
  connection: JSON.stringify(setup.config[source]),
  signIn: source === 'hermes' ? setup.signIn.hermes.status : null,
});

export const useLoadedSetupOf = (): ((source: AgentWorkSourceKind) => SetupMark | null) => {
  const { data } = useLoadedAgentSetup(useAgentOverviewClient());
  return (source) => (data === undefined ? null : markOf(data, source));
};

export const useSetupMark = (source: AgentWorkSourceKind): SetupMark | null => {
  const { data } = useAgentSetupQuery(useAgentOverviewClient());
  return useMemo(() => (data === undefined ? null : markOf(data, source)), [data, source]);
};
