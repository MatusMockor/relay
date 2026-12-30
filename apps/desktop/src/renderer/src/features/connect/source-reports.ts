import { useAccounts, useChatConnections } from '@relay/client/react';
import type { AgentSourceKind, SourceKey } from '@relay/shared';
import { useServices } from '../../data/hooks/services-context';
import { useDeviceSettings } from '../../data/hooks/use-device-settings';
import { useAgentOverviewEnabled, useSourceVisible } from '../../data/hooks/use-source-visibility';
import { useAgentOverviewClient, useVisibleAgentClient } from '../agents/use-agent-overview';
import { useAgentSetupQuery } from '../agents/use-agent-setup-query';
import { isAgentSourceConnected } from './agent-connection';

export type SourceReport = 'connected' | 'missing' | 'unavailable' | 'loading' | 'failed';

export type SourceReports = Readonly<Record<SourceKey, SourceReport>>;

interface Answer<Data> {
  readonly data: Data | undefined;
  readonly isError: boolean;
  readonly fetchStatus: string;
}

const reportOf = <Data>(answer: Answer<Data>, connected: (data: Data) => boolean): SourceReport => {
  if (answer.data !== undefined) {
    return connected(answer.data) ? 'connected' : 'missing';
  }
  return answer.isError || answer.fetchStatus === 'paused' ? 'failed' : 'loading';
};

const isFilled = (items: readonly unknown[]): boolean => items.length > 0;

export const useSourceReports = (): SourceReports => {
  const { chat } = useServices();
  const settings = useDeviceSettings();
  const slackVisible = useSourceVisible('slack');
  const accounts = useAccounts();
  const connections = useChatConnections();
  const overviewEnabled = useAgentOverviewEnabled();
  const agentClient = useAgentOverviewClient();
  const setup = useAgentSetupQuery(useVisibleAgentClient());

  const settled = (visible: boolean, report: () => SourceReport): SourceReport => {
    if (settings.data === undefined) {
      return settings.isError ? 'failed' : 'loading';
    }
    return visible ? report() : 'missing';
  };
  const slack = (): SourceReport =>
    chat === undefined
      ? 'unavailable'
      : settled(slackVisible, () => reportOf(connections, isFilled));
  const agent = (source: AgentSourceKind): SourceReport =>
    agentClient === null
      ? 'unavailable'
      : settled(overviewEnabled, () =>
          reportOf(setup, (data) => isAgentSourceConnected(data, source)),
        );
  return {
    slack: slack(),
    discord: reportOf(settings, ({ discord }) => isFilled(discord.shortcuts)),
    t3: agent('t3'),
    hermes: agent('hermes'),
    paperclip: agent('paperclip'),
    mail: reportOf(accounts, isFilled),
  };
};
