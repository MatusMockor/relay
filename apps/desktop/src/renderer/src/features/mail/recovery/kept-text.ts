import type { Draft, RecoveryCopy } from '@relay/shared';
import { fullTextOf } from '../../../state/full-text';
import { draftOfCopy, droppedRecipients } from './draft-of-copy';

export const keptDraftOf = (
  { content }: RecoveryCopy,
  drafts: readonly Draft[],
): Draft | undefined => {
  if (droppedRecipients(content).length > 0) {
    return undefined;
  }
  const text = fullTextOf(draftOfCopy(content));
  return drafts.find((draft) => fullTextOf(draft) === text);
};

export const withoutRepeats = (copies: readonly RecoveryCopy[]): readonly RecoveryCopy[] => {
  const texts = copies.map(({ content }) => fullTextOf(draftOfCopy(content)));
  return copies.filter((_copy, index) => texts.indexOf(texts[index] ?? '') === index);
};
