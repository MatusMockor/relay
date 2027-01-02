import { type AgentOverview, type AgentSourceKind, visibleAgentSources } from '@relay/shared';
import { useMemo } from 'react';
import { useDeviceSettings } from '../../data/hooks/use-device-settings';

export const snapshotsOf = (
  overview: AgentOverview,
  sources: readonly AgentSourceKind[],
): AgentOverview => overview.filter(({ source }) => sources.includes(source));

export const isFirstReadDone = (
  overview: AgentOverview,
  sources: readonly AgentSourceKind[],
): boolean => sources.every((kind) => overview.some(({ source }) => source === kind));

export const useVisibleAgentSources = (): readonly AgentSourceKind[] | null => {
  const { data } = useDeviceSettings();
  return useMemo(() => (data === undefined ? null : visibleAgentSources(data)), [data]);
};
