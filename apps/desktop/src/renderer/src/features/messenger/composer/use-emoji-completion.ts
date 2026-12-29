import { type KeyboardEvent, useState } from 'react';
import type { CustomEmoji } from '../../emoji/custom-emoji';
import {
  applyEmojiCompletion,
  type CompletedText,
  completeEmoji,
  type EmojiCompletion,
  emojiCompletionAction,
} from '../../emoji/emoji-completion';
import type { EmojiOption } from '../../emoji/emoji-options';
import { readPreferredSkinTone } from '../../emoji/preferred-skin-tone';

export interface EmojiCompletionInput {
  readonly text: string;
  readonly customEmoji: readonly CustomEmoji[];
  readonly onComplete: (next: CompletedText) => void;
}

export interface EmojiCompletionState {
  readonly completion: EmojiCompletion | null;
  readonly active: number;
  readonly setActive: (index: number) => void;
  readonly follow: (text: string, caret: number) => void;
  readonly close: () => void;
  readonly pick: (option: EmojiOption) => void;
  readonly onKey: (event: KeyboardEvent) => boolean;
}

export const useEmojiCompletion = ({
  text,
  customEmoji,
  onComplete,
}: EmojiCompletionInput): EmojiCompletionState => {
  const [completion, setCompletion] = useState<EmojiCompletion | null>(null);
  const [active, setActive] = useState(0);
  const close = () => {
    setCompletion(null);
  };
  const pick = (option: EmojiOption) => {
    if (completion === null) {
      return;
    }
    close();
    onComplete(applyEmojiCompletion(text, completion, option, readPreferredSkinTone()));
  };
  const follow = (value: string, caret: number) => {
    setActive(0);
    setCompletion(completeEmoji(value, caret, customEmoji));
  };
  const onKey = (event: KeyboardEvent): boolean => {
    const action =
      completion === null ? null : emojiCompletionAction(event.key, active, completion);
    if (action === null) {
      return false;
    }
    event.preventDefault();
    if (action.kind === 'move') {
      setActive(action.active);
    }
    if (action.kind === 'close') {
      close();
    }
    if (action.kind === 'pick') {
      pick(action.option);
    }
    return true;
  };
  return { completion, active, setActive, follow, close, pick, onKey };
};
