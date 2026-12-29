import { hasOpenLayer } from '@relay/ui';
import { useEffect, useRef } from 'react';
import { isTyping } from '../../keyboard/key-handlers';

export interface CitationKeyActions {
  readonly onCite: () => void;
  readonly onAside: () => void;
  readonly onDismiss: () => void;
}

const actionFor = (key: string, actions: CitationKeyActions): (() => void) | undefined =>
  new Map([
    ['q', actions.onCite],
    ['b', actions.onAside],
    ['escape', actions.onDismiss],
  ]).get(key.toLowerCase());

export const useCitationKeys = (actions: CitationKeyActions): void => {
  const latest = useRef(actions);
  latest.current = actions;
  useEffect(() => {
    const listener = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) {
        return;
      }
      if (event.defaultPrevented || hasOpenLayer() || isTyping(event.target)) {
        return;
      }
      const run = actionFor(event.key, latest.current);
      if (run === undefined) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      run();
    };
    document.addEventListener('keydown', listener, { capture: true });
    return () => {
      document.removeEventListener('keydown', listener, { capture: true });
    };
  }, []);
};
