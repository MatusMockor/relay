import type { DraftContent, DraftId } from '@relay/shared';
import { useEffect, useRef } from 'react';
import type { DraftWriter } from '../../state/draft-writer';

export const AUTOSAVE_DELAY_MS = 1_200;

export const useComposeDraft = (writer: DraftWriter) => {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cancelScheduled = () => {
    if (timer.current !== null) {
      clearTimeout(timer.current);
      timer.current = null;
    }
  };
  const save = (content: DraftContent): Promise<DraftId> => {
    cancelScheduled();
    return writer.save(content);
  };
  const ensure = (content: () => DraftContent | null): Promise<DraftId> =>
    writer.ensure(() => {
      const ready = content();
      if (ready === null) {
        throw new Error('Najprv pridaj e-mailový účet');
      }
      return ready;
    });
  const schedule = (content: DraftContent) => {
    cancelScheduled();
    timer.current = setTimeout(() => {
      timer.current = null;
      void save(content).catch(() => undefined);
    }, AUTOSAVE_DELAY_MS);
  };
  const discard = (): Promise<void> => {
    cancelScheduled();
    return writer.remove();
  };
  useEffect(() => cancelScheduled, []);
  return { writer, current: writer.current, save, ensure, schedule, discard, cancelScheduled };
};

export type ComposeDraft = ReturnType<typeof useComposeDraft>;
