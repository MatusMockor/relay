import type { DraftContent, DraftId } from '@relay/shared';
import { useEffect, useRef } from 'react';
import type { DraftWriter } from '../../state/draft-writer';
import { NO_ACCOUNT } from '../mail/sender';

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
  const keep = (content: DraftContent): Promise<unknown> => {
    cancelScheduled();
    return writer.isSaved(content) ? Promise.resolve() : writer.save(content);
  };
  const ensure = (content: () => DraftContent | null): Promise<DraftId> =>
    writer.ensure(() => {
      const ready = content();
      if (ready === null) {
        throw new Error(NO_ACCOUNT);
      }
      return ready;
    });
  const schedule = (content: DraftContent) => {
    cancelScheduled();
    if (writer.isSaved(content)) {
      return;
    }
    timer.current = setTimeout(() => {
      timer.current = null;
      void save(content).catch(() => undefined);
    }, AUTOSAVE_DELAY_MS);
  };
  const discard = async (): Promise<void> => {
    cancelScheduled();
    await writer.remove();
  };
  useEffect(() => cancelScheduled, []);
  return {
    current: writer.current,
    isSaved: writer.isSaved,
    save,
    keep,
    ensure,
    schedule,
    discard,
    cancelScheduled,
  };
};

export type ComposeDraft = ReturnType<typeof useComposeDraft>;
