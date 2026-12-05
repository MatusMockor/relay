import type { Message, MessageId } from '@relay/shared';
import { useState } from 'react';

export interface OpenMessages {
  readonly isOpen: (id: MessageId) => boolean;
  readonly toggle: (id: MessageId) => void;
}

interface State {
  readonly last: MessageId | null;
  readonly open: ReadonlySet<MessageId>;
}

export const useOpenMessages = (messages: readonly Message[]): OpenMessages => {
  const last = messages.at(-1)?.id ?? null;
  const [{ last: shown, open }, setState] = useState<State>({ last: null, open: new Set() });
  if (last !== null && last !== shown) {
    setState({ last, open: new Set([...open, last]) });
  }
  return {
    isOpen: (id) => id === last || open.has(id),
    toggle: (id) => {
      setState((current) => ({
        ...current,
        open: current.open.has(id)
          ? new Set([...current.open].filter((other) => other !== id))
          : new Set([...current.open, id]),
      }));
    },
  };
};
