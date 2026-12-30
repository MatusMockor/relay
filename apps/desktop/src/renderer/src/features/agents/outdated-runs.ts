import type { AgentOverview, AgentSourceKind, AgentSourceSnapshot } from '@relay/shared';

export const isOutdated = ({ status, runs }: AgentSourceSnapshot): boolean =>
  status !== 'ok' && runs.length > 0;

export const outdatedSince = (overview: AgentOverview, source: AgentSourceKind): string | null =>
  overview.find((snapshot) => snapshot.source === source && isOutdated(snapshot))?.checkedAt ??
  null;
