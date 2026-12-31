import { useAccounts, useChatConnections } from '@relay/client/react';
import { type AgentSourceKind, isAgentSourceConnected, type SourceKey } from '@relay/shared';
import { useServices } from '../../data/hooks/services-context';
import { useDeviceSettings } from '../../data/hooks/use-device-settings';
import { useAgentOverviewClient, useVisibleAgentClient } from '../agents/use-agent-overview';
import { useAgentSetupQuery } from '../agents/use-agent-setup-query';
import { isFilled, reportOf, type SourceReport } from './source-report';
import { useDiscordReport } from './use-discord-report';
import { useHiddenSources } from './use-hidden-sources';
import { useStoredSources } from './use-stored-sources';

export type { SourceReport } from './source-report';

export type SourceReports = Readonly<Record<SourceKey, SourceReport>>;

export const useSourceReports = (): SourceReports => {
  const { chat } = useServices();
  const settings = useDeviceSettings();
  const hidden = useHiddenSources();
  const stored = useStoredSources();
  const accounts = useAccounts();
  const connections = useChatConnections();
  const discord = useDiscordReport();
  const agentClient = useAgentOverviewClient();
  const setup = useAgentSetupQuery(useVisibleAgentClient());

  const settled = (source: SourceKey, visible: () => SourceReport): SourceReport => {
    if (settings.data === undefined) {
      return settings.isError ? 'failed' : 'loading';
    }
    return hidden.includes(source) ? reportOf(stored, (keys) => keys.includes(source)) : visible();
  };
  const slack = (): SourceReport =>
    chat === undefined ? 'unavailable' : settled('slack', () => reportOf(connections, isFilled));
  const agent = (source: AgentSourceKind): SourceReport =>
    agentClient === null
      ? 'unavailable'
      : settled(source, () => reportOf(setup, (data) => isAgentSourceConnected(data, source)));
  return {
    slack: slack(),
    discord,
    t3: agent('t3'),
    hermes: agent('hermes'),
    paperclip: agent('paperclip'),
    mail: reportOf(accounts, isFilled),
  };
};
