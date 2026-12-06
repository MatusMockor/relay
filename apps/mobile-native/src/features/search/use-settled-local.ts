import type { SearchSession } from '@relay/client';
import { useRef } from 'react';

interface SettledLocal {
  readonly query: string;
  readonly keys: ReadonlySet<string>;
}

export const useSettledLocal = (
  session: SearchSession,
  settled: boolean,
): ReadonlySet<string> | undefined => {
  const snapshot = useRef<SettledLocal | null>(null);
  if (settled && snapshot.current?.query !== session.query) {
    snapshot.current = { query: session.query, keys: new Set(session.localKeys) };
  }
  return snapshot.current?.query === session.query ? snapshot.current.keys : undefined;
};
