import type { SourceKey } from '@relay/shared';
import { useSourceVisibility } from '../../data/hooks/use-source-visibility';
import {
  type SourceConnection,
  useSourceConnections,
  useSourceConnectionsKnown,
} from '../connect/source-connection';

export type SourceState = SourceConnection | 'hidden' | 'pending';

export type SourceStates = Readonly<Record<SourceKey, SourceState>>;

export const useSourceStates = (): SourceStates => {
  const { hiddenSources } = useSourceVisibility();
  const connections = useSourceConnections();
  const known = useSourceConnectionsKnown();
  const stateOf = (key: SourceKey): SourceState => {
    if (hiddenSources.includes(key)) {
      return 'hidden';
    }
    return known[key] ? connections[key] : 'pending';
  };
  return {
    slack: stateOf('slack'),
    discord: stateOf('discord'),
    t3: stateOf('t3'),
    hermes: stateOf('hermes'),
    paperclip: stateOf('paperclip'),
    mail: stateOf('mail'),
  };
};
