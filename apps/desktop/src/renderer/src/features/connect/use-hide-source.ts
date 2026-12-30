import { describeError } from '@relay/client';
import type { SourceKey } from '@relay/shared';
import { useEffect, useRef } from 'react';
import { useSetSourceHidden, useSourceVisibility } from '../../data/hooks/use-source-visibility';
import { showToast } from '../../state/toast-store';
import { visibilityButtonId } from './SourceRow';

export const useHideSource = () => {
  const { hiddenSources } = useSourceVisibility();
  const visibility = useSetSourceHidden();
  const moved = useRef<SourceKey | null>(null);
  useEffect(() => {
    if (moved.current === null) {
      return;
    }
    document.getElementById(visibilityButtonId(moved.current))?.focus();
    moved.current = null;
  }, [hiddenSources]);
  const setHidden = (source: SourceKey, hidden: boolean): void => {
    moved.current = source;
    visibility.mutate(
      { source, hidden },
      {
        onError: (error) => {
          moved.current = null;
          showToast(describeError(error));
        },
      },
    );
  };
  return { hiddenSources, pending: visibility.isPending, setHidden };
};
