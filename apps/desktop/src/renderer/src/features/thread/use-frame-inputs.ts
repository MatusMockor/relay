import type { ChatQuoteSource } from '@relay/shared';
import { type RefObject, useCallback, useContext, useEffect, useRef } from 'react';
import { listenForSelection } from '../quote-selection/listen-for-selection';
import { registerQuotable } from '../quote-selection/quotable-registry';
import { QuoteSourceContext } from '../quote-selection/quote-source-context';
import { listenForSearchKeys } from '../search/frame-search-keys';
import { listenForHistoryInputs } from '../shell/history-inputs';

const listenForQuotes = (view: Window, source: ChatQuoteSource | null) =>
  source === null
    ? []
    : [registerQuotable(view.document.documentElement, source), listenForSelection(view)];

const listenForFrameInputs = (view: Window, source: ChatQuoteSource | null): (() => void) => {
  const stops = [
    listenForHistoryInputs(view),
    listenForSearchKeys(view),
    ...listenForQuotes(view, source),
  ];
  return () => {
    stops.forEach((stop) => {
      stop();
    });
  };
};

export const useFrameInputs = (ref: RefObject<HTMLIFrameElement | null>): (() => void) => {
  const source = useContext(QuoteSourceContext);
  const stop = useRef<(() => void) | null>(null);
  useEffect(
    () => () => {
      stop.current?.();
    },
    [],
  );
  return useCallback(() => {
    stop.current?.();
    const view = ref.current?.contentWindow ?? null;
    stop.current = view === null ? null : listenForFrameInputs(view, source);
  }, [ref, source]);
};
