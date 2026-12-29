import { useEffect, useRef } from 'react';
import { runCitationKey } from './citation-keys';

export interface CitationKeyActions {
  readonly onCite: () => void;
  readonly onAside: () => void;
  readonly onDismiss: () => void;
}

const keysOf = ({ onCite, onAside, onDismiss }: CitationKeyActions) =>
  new Map([
    ['q', onCite],
    ['b', onAside],
    ['escape', onDismiss],
  ]);

export const useCitationKeys = (actions: CitationKeyActions): void => {
  const latest = useRef(actions);
  latest.current = actions;
  useEffect(() => {
    const listener = (event: KeyboardEvent) => {
      runCitationKey(event, keysOf(latest.current));
    };
    document.addEventListener('keydown', listener, { capture: true });
    return () => {
      document.removeEventListener('keydown', listener, { capture: true });
    };
  }, []);
};
