import type { AgentWorkDetail } from '@relay/shared';
import { useLayoutEffect, useRef } from 'react';
import { setUi, useUiStore } from '../../../state/ui-store';

export const useWorkDocument = (detail: AgentWorkDetail | null): string | null => {
  const wanted = useUiStore(({ workDocument }) => workDocument);
  const sourceKey = detail?.sourceKey ?? null;
  const known = useRef(sourceKey);
  useLayoutEffect(() => {
    const before = known.current;
    known.current = sourceKey ?? before;
    if (before !== null && sourceKey !== null && before !== sourceKey) {
      setUi({ workDocument: null });
    }
  }, [sourceKey]);
  return detail === null ? null : wanted;
};
