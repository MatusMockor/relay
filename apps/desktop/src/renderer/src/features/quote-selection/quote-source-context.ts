import type { ChatQuoteSource } from '@relay/shared';
import { createContext, type RefCallback, useCallback, useContext } from 'react';
import { registerQuotable } from './quotable-registry';

export const QuoteSourceContext = createContext<ChatQuoteSource | null>(null);

export const useQuotable = (): RefCallback<Element> => {
  const source = useContext(QuoteSourceContext);
  return useCallback(
    (root) => (root === null || source === null ? undefined : registerQuotable(root, source)),
    [source],
  );
};
