import type { Draft, RecoveryCopy } from '@relay/shared';
import { rememberReturned, returnedSendOf } from '../returned-sends';
import { loadReturned } from '../returned-store';
import { keptDraftOf } from './kept-text';
import type { SendState } from './send-state';

export const isSettled = (
  copy: RecoveryCopy,
  state: SendState | undefined,
  drafts: readonly Draft[],
): boolean => {
  if (state === 'sent') {
    return true;
  }
  const isKnown = copy.stage === 'writing' || state !== undefined;
  return isKnown && keptDraftOf(copy, drafts) !== undefined;
};

export const keepWarning = (
  copy: RecoveryCopy,
  state: SendState | undefined,
  drafts: readonly Draft[],
): void => {
  const draft = keptDraftOf(copy, drafts);
  if (copy.stage === 'writing' || state === 'sent' || draft === undefined) {
    return;
  }
  rememberReturned({ ...returnedSendOf(draft, draft.id), id: copy.id, uncertain: true });
  loadReturned();
};
