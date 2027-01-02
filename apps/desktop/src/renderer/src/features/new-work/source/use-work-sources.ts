import {
  type AgentSourceKind,
  type AgentWorkSourceKind,
  isAgentSourceConnected,
  type LauncherConnection,
} from '@relay/shared';
import { skipToken, useQuery } from '@tanstack/react-query';
import { useAgentWorkClient } from '../../agent-work/use-agent-work-client';
import { useVisibleAgentClient } from '../../agents/use-agent-overview';
import { useAgentSetupQuery } from '../../agents/use-agent-setup-query';
import { useVisibleAgentSources } from '../../agents/use-visible-overview';
import { reportOf } from '../../connect/source-report';
import { useLauncherClient } from '../../launcher/use-launcher-client';
import {
  agentAvailability,
  type Availability,
  LOADING,
  MISSING,
  READY,
} from './source-availability';
import { LIVE, type SourceTargets, useSourceTargets } from './use-source-targets';

const TILE_ORDER: readonly AgentSourceKind[] = ['hermes', 'paperclip', 't3'];

const EXPIRED: Availability = { kind: 'signIn', message: 'Prihlásenie do T3 Code vypršalo.' };

const threadAvailability = (connection: LauncherConnection | undefined): Availability => {
  if (connection === undefined) {
    return LOADING;
  }
  if (connection.state === 'missing') {
    return MISSING;
  }
  return connection.state === 'expired' ? EXPIRED : READY;
};

export interface WorkSources {
  readonly sources: readonly AgentSourceKind[] | null;
  readonly availability: Readonly<Record<AgentSourceKind, Availability>>;
  readonly targets: Readonly<Record<AgentWorkSourceKind, SourceTargets>>;
  readonly checking: (source: AgentWorkSourceKind) => boolean;
  readonly retry: (source: AgentWorkSourceKind) => void;
}

export const useWorkSources = (): WorkSources => {
  const visible = useVisibleAgentSources();
  const workClient = useAgentWorkClient();
  const launcher = useLauncherClient();
  const setup = useAgentSetupQuery(useVisibleAgentClient());
  const isListed = (source: AgentWorkSourceKind): boolean =>
    visible?.includes(source) === true &&
    setup.data !== undefined &&
    isAgentSourceConnected(setup.data, source);
  const targets = {
    hermes: useSourceTargets('hermes', workClient, isListed('hermes')),
    paperclip: useSourceTargets('paperclip', workClient, isListed('paperclip')),
  };
  const connection = useQuery({
    ...LIVE,
    queryKey: ['launcher', 'connection'],
    queryFn: launcher === null ? skipToken : () => launcher.connection(),
  });
  const agent = (source: AgentWorkSourceKind): Availability =>
    agentAvailability(
      source,
      reportOf(setup, (data) => isAgentSourceConnected(data, source)),
      targets[source],
    );
  return {
    sources: visible === null ? null : TILE_ORDER.filter((source) => visible.includes(source)),
    availability: {
      hermes: agent('hermes'),
      paperclip: agent('paperclip'),
      t3: threadAvailability(connection.data),
    },
    targets,
    checking: (source) => targets[source].isFetching || setup.isFetching,
    retry: (source) => {
      void setup.refetch();
      targets[source].reread();
    },
  };
};
