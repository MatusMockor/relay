import { type AgentSourceKind, visibleAgentSources } from '@relay/shared';
import { useDeviceSettings } from '../../data/hooks/use-device-settings';
import { useSourceVisibility } from '../../data/hooks/use-source-visibility';
import { useSourceReports } from '../connect/source-reports';
import type { NextAgents, NextMessages } from './use-next-sources';

const useAgentsRead = ({ overview }: NextAgents): boolean => {
  const visibility = useSourceVisibility();
  const reports = useSourceReports();
  const isRead = (kind: AgentSourceKind): boolean =>
    reports[kind] !== 'loading' &&
    (reports[kind] !== 'connected' || overview.some(({ source }) => source === kind));
  return visibleAgentSources(visibility).every(isRead);
};

export const useFirstLoadDone = (
  sectionsLoading: number,
  messages: NextMessages,
  agents: NextAgents,
): boolean => {
  const { isPending } = useDeviceSettings();
  const { slack } = useSourceReports();
  const agentsRead = useAgentsRead(agents);
  const isConnecting =
    slack === 'loading' || messages.connections.some(({ status }) => status === 'connecting');
  return !isPending && sectionsLoading === 0 && agentsRead && !isConnecting;
};
