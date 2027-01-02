import { type ReactNode, useEffect, useMemo, useState } from 'react';
import { OPEN_GUARD, PressGuardContext, usePressGuard } from './press-guard';

export const SETTLE_MS = 400;

interface Settled {
  readonly mark: string | null;
  readonly since: number;
}

export interface SettledPressesProps {
  readonly mark: string | null;
  readonly arrived: boolean;
  readonly children: ReactNode;
}

export function SettledPresses({ mark, arrived, children }: SettledPressesProps) {
  const outer = usePressGuard();
  const [settled, setSettled] = useState<Settled>({ mark: null, since: OPEN_GUARD.since });
  const atOnce = settled.mark === null && !arrived;
  const pending = mark !== null && mark !== settled.mark;
  useEffect(() => {
    if (!pending) {
      return undefined;
    }
    if (atOnce) {
      setSettled({ mark, since: performance.now() });
      return undefined;
    }
    const timer = window.setTimeout(() => {
      setSettled({ mark, since: performance.now() });
    }, SETTLE_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, [atOnce, mark, pending]);
  const settling = outer.settling || (pending && !atOnce);
  const since = Math.max(outer.since, settled.since);
  const guard = useMemo(() => ({ settling, since }), [settling, since]);
  return <PressGuardContext value={guard}>{children}</PressGuardContext>;
}
