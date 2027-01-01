import type { EventHub } from '@relay/local-runtime';
import type { AgentOverviewEvent, AgentSourceKind } from '@relay/shared/domain';

export const onSignInRefused = (
  changes: EventHub<AgentOverviewEvent>,
  listener: (source: AgentSourceKind) => void,
): (() => void) => {
  const refused = new Set<AgentSourceKind>();
  return changes.subscribe((event) => {
    if (event.type !== 'source.changed') {
      return;
    }
    const { source, status } = event.snapshot;
    const wasRefused = refused.delete(source);
    if (status !== 'signInRequired') {
      return;
    }
    refused.add(source);
    if (!wasRefused) {
      listener(source);
    }
  });
};
