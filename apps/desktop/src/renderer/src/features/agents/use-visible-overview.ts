import { type AgentOverview, type AgentSourceKind, visibleAgentSources } from '@relay/shared';
import { useDeviceSettings } from '../../data/hooks/use-device-settings';

export const shownSnapshots = (
  overview: AgentOverview,
  sources: readonly AgentSourceKind[],
  source: AgentSourceKind | null,
): AgentOverview =>
  overview.filter(
    (snapshot) =>
      sources.includes(snapshot.source) && (source === null || snapshot.source === source),
  );

export const useVisibleAgentSources = (): readonly AgentSourceKind[] | null => {
  const { data } = useDeviceSettings();
  return data === undefined ? null : visibleAgentSources(data);
};
