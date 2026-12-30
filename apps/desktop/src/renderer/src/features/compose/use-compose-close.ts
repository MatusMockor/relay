import { describeError } from '@relay/client';
import { queryKeys } from '@relay/client/react';
import type { DraftContent } from '@relay/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { createRepeatedClose } from '../../state/repeated-close';
import { showFailure, showToast } from '../../state/toast-store';
import type { ComposeDraft } from './use-compose-draft';

export interface ComposeCloseInput {
  readonly draft: ComposeDraft;
  readonly content: () => DraftContent | null;
  readonly empty: boolean;
  readonly unsavable: string | null;
  readonly text: string;
  readonly keepsDraft: boolean;
  readonly saving: boolean;
  readonly setSaving: (saving: boolean) => void;
  readonly close: () => void;
}

export const useComposeClose = (input: ComposeCloseInput): (() => void) => {
  const queryClient = useQueryClient();
  const warnedText = useRef<string | null>(null);
  const [repeated] = useState(createRepeatedClose);
  const { draft, setSaving, close } = input;
  const discard = () => {
    draft.cancelScheduled();
    const discarded = input.keepsDraft ? Promise.resolve() : draft.discard();
    void discarded.catch(() => undefined);
    close();
  };
  return () => {
    if (input.saving) {
      return;
    }
    const ready = input.content();
    if (input.empty) {
      discard();
      return;
    }
    if (ready === null || input.unsavable !== null) {
      if (warnedText.current === input.text && repeated.isDeliberate()) {
        discard();
        return;
      }
      warnedText.current = input.text;
      repeated.refused();
      showFailure(`${input.unsavable ?? ''}. Text sa nedá uložiť, ďalšie zatvorenie ho zahodí.`);
      return;
    }
    setSaving(true);
    draft.keep(ready).then(
      () => {
        close();
        showToast('Koncept uložený do Konceptov');
        void queryClient.invalidateQueries({ queryKey: queryKeys.drafts() });
      },
      (error: unknown) => {
        setSaving(false);
        showToast(`Koncept sa nepodarilo uložiť: ${describeError(error)}`);
      },
    );
  };
};
