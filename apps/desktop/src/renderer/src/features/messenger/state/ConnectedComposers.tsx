import { useChatConnections } from '@relay/client/react';
import { useEffect } from 'react';
import { keepComposersOf } from './composer-store';

export function ConnectedComposers() {
  const { data: connections } = useChatConnections();
  useEffect(() => {
    if (connections === undefined) {
      return;
    }
    keepComposersOf(connections.map((connection) => connection.id));
  }, [connections]);
  return null;
}
