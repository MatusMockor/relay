import { describeError } from '@relay/client';
import type { SourceKey } from '@relay/shared';
import { useEffect, useRef } from 'react';
import { useSetSourceHidden } from '../../data/hooks/use-source-visibility';
import { showToast } from '../../state/toast-store';
import { useHideNote } from '../discord-launch/use-hide-note';
import { visibilityButtonId } from './SourceRow';
import { useHiddenSources } from './use-hidden-sources';

const NOTE_TOAST_MS = 10_000;

export const useHideSource = () => {
  const hiddenSources = useHiddenSources();
  const hideNote = useHideNote();
  const visibility = useSetSourceHidden();
  const moved = useRef<SourceKey | null>(null);
  useEffect(() => {
    if (moved.current === null) {
      return;
    }
    document.getElementById(visibilityButtonId(moved.current))?.focus();
    moved.current = null;
  }, [hiddenSources]);
  const setHidden = async (source: SourceKey, hidden: boolean): Promise<void> => {
    const note = hidden ? await hideNote(source) : null;
    moved.current = source;
    visibility.mutate(
      { source, hidden },
      {
        onSuccess: () => {
          if (note === null) {
            return;
          }
          showToast(note, { ms: NOTE_TOAST_MS });
        },
        onError: (error) => {
          moved.current = null;
          showToast(describeError(error));
        },
      },
    );
  };
  return { hiddenSources, pending: visibility.isPending, setHidden };
};
