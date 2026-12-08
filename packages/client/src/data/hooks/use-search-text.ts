import { useEffect, useState } from 'react';

export interface SearchText {
  readonly text: string;
  readonly query: string | null;
  readonly setText: (text: string) => void;
}

const SEARCH_DELAY_MS = 200;

export const useSearchText = (): SearchText => {
  const [text, setText] = useState('');
  const [settled, setSettled] = useState('');
  const trimmed = text.trim();
  useEffect(() => {
    if (trimmed === settled) {
      return undefined;
    }
    const timer = setTimeout(() => {
      setSettled(trimmed);
    }, SEARCH_DELAY_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [text, trimmed, settled]);
  return { text, query: trimmed === '' || trimmed !== settled ? null : trimmed, setText };
};
