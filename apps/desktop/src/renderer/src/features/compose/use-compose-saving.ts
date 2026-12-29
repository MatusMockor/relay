import type { DraftContent } from '@relay/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { writtenText } from '../../state/unsaved-text';
import { useUnsavedWork } from '../../state/use-unsaved-work';
import type { UnsavedText } from '../../state/unsaved-work';
import type { ComposeDraft } from './use-compose-draft';

interface ComposeSavingInput {
  readonly draft: ComposeDraft;
  readonly content: () => DraftContent | null;
  readonly blank: boolean;
  readonly saving: boolean;
  readonly changes: readonly unknown[];
}

export const useComposeSaving = (input: ComposeSavingInput) => {
  const queryClient = useQueryClient();
  const { draft } = input;
  const written = (ready: DraftContent): UnsavedText =>
    writtenText(queryClient, ready, draft.current());
  const worthSaving = (): DraftContent | null =>
    input.blank && draft.current() === null ? null : input.content();
  const autosave = useRef<() => void>(() => undefined);
  autosave.current = () => {
    const ready = worthSaving();
    if (ready !== null && !input.saving) {
      draft.schedule(ready);
    }
  };
  useUnsavedWork({
    text: () => {
      const ready = worthSaving();
      return ready === null ? null : written(ready);
    },
    save: ({ content }) => draft.save(content),
  });
  const touched = useRef(false);
  useEffect(() => {
    if (!touched.current) {
      touched.current = true;
      return;
    }
    autosave.current();
  }, input.changes);
  return { written };
};
