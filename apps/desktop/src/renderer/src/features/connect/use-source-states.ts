import { useAccounts, useChatConnections } from '@relay/client/react';
import type { AgentSourceKind, SourceKey } from '@relay/shared';
import { useAgentOverview, useVisibleAgentClient } from '../agents/use-agent-overview';
import {
  agentState,
  CONNECTED,
  mailState,
  plainState,
  slackState,
  type SourceState,
} from './source-state';
import { type SourceReport, useSourceReports } from './source-reports';

export const SLACK_LOCAL_ONLY = 'Slack funguje len v lokálnom režime, bez servera.';
export const AGENTS_DESKTOP_ONLY = 'Funguje len v aplikácii Relay pre počítač.';

export const useSourceStates = (): Readonly<Record<SourceKey, SourceState>> => {
  const reports = useSourceReports();
  const connections = useChatConnections();
  const accounts = useAccounts();
  const snapshots = useAgentOverview(useVisibleAgentClient());
  const stateOf = (
    report: SourceReport,
    connected: () => SourceState,
    unavailable = AGENTS_DESKTOP_ONLY,
  ): SourceState => (report === 'connected' ? connected() : plainState(report, unavailable));
  const agent = (source: AgentSourceKind): SourceState =>
    stateOf(reports[source], () =>
      agentState(
        snapshots.data?.find((snapshot) => snapshot.source === source),
        snapshots.isError,
      ),
    );
  return {
    slack: stateOf(reports.slack, () => slackState(connections.data ?? []), SLACK_LOCAL_ONLY),
    discord: stateOf(reports.discord, () => CONNECTED),
    t3: agent('t3'),
    hermes: agent('hermes'),
    paperclip: agent('paperclip'),
    mail: stateOf(reports.mail, () => mailState(accounts.data ?? [])),
  };
};
