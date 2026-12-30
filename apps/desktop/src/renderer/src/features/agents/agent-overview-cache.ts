import type { AgentOverview, AgentOverviewEvent, AgentSourceKind } from '@relay/shared';

export const AGENT_OVERVIEW_QUERY = ['agents', 'overview'] as const;
export const AGENT_SETUP_QUERY = ['agents', 'setup'] as const;

const SOURCE_ORDER: readonly AgentSourceKind[] = ['t3', 'hermes', 'paperclip'];

export const applyOverviewEvent = (
  overview: AgentOverview | undefined,
  event: AgentOverviewEvent,
): AgentOverview | undefined => {
  if (overview === undefined) {
    return undefined;
  }
  if (event.type === 'reset') {
    return [];
  }
  if (event.type === 'source.removed') {
    return overview.filter(({ source }) => source !== event.source);
  }
  const { snapshot } = event;
  return [...overview.filter(({ source }) => source !== snapshot.source), snapshot].sort(
    (left, right) => SOURCE_ORDER.indexOf(left.source) - SOURCE_ORDER.indexOf(right.source),
  );
};
