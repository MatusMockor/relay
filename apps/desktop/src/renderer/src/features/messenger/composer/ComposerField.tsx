import { type RefObject, useId } from 'react';
import {
  applyEmojiCompletion,
  completeEmoji,
  type EmojiCompletion,
} from '../../emoji/emoji-completion';
import type { EmojiOption } from '../../emoji/emoji-options';
import { completionOptionId } from '../../emoji/CompletionListbox';
import { EmojiCompletionList } from '../../emoji/EmojiCompletionList';
import { readPreferredSkinTone } from '../../emoji/preferred-skin-tone';
import {
  applyMention,
  completeMention,
  type MentionCompletion,
} from '../mentions/mention-completion';
import type { MentionOption } from '../mentions/mention-options';
import { type MentionText, typedText } from '../mentions/mention-text';
import { MentionCompletionList } from '../mentions/MentionCompletionList';
import { useMessenger } from '../state/messenger-context';
import { useCompletion } from './use-completion';

export interface ComposerFieldProps {
  readonly area: RefObject<HTMLTextAreaElement | null>;
  readonly label: string;
  readonly placeholder?: string;
  readonly value: MentionText;
  readonly readOnly: boolean;
  readonly onValue: (value: MentionText) => void;
  readonly onComplete: (value: MentionText, caret: number) => void;
  readonly onSubmit: () => void;
  readonly onCancel?: () => void;
}

export function ComposerField({
  area,
  label,
  placeholder,
  value,
  readOnly,
  onValue,
  onComplete,
  onSubmit,
  onCancel,
}: ComposerFieldProps) {
  const { customEmoji, mentionSources } = useMessenger();
  const listId = useId();
  const emoji = useCompletion<EmojiOption, EmojiCompletion>((found, option) => {
    const next = applyEmojiCompletion(value.text, found, option, readPreferredSkinTone());
    onComplete(typedText(value, next.text, next.caret), next.caret);
  });
  const mention = useCompletion<MentionOption, MentionCompletion>((found, option) => {
    const next = applyMention(value, found, option);
    onComplete(next.value, next.caret);
  });
  const offers = [mention, emoji];
  const open = offers.find((offer) => offer.completion !== null);
  const follow = (next: MentionText, caret: number) => {
    emoji.offer(completeEmoji(next.text, caret, customEmoji));
    mention.offer(completeMention(next, caret, mentionSources));
  };
  return (
    <div className="cm-field">
      {emoji.completion === null ? null : (
        <EmojiCompletionList
          id={listId}
          completion={emoji.completion}
          active={emoji.active}
          tone={readPreferredSkinTone()}
          customEmoji={customEmoji}
          onActive={emoji.setActive}
          onPick={emoji.pick}
        />
      )}
      {mention.completion === null ? null : (
        <MentionCompletionList
          id={listId}
          completion={mention.completion}
          active={mention.active}
          onActive={mention.setActive}
          onPick={mention.pick}
        />
      )}
      <textarea
        ref={area}
        rows={1}
        aria-label={label}
        aria-autocomplete="list"
        aria-controls={open === undefined ? undefined : listId}
        aria-activedescendant={
          open === undefined ? undefined : completionOptionId(listId, open.active)
        }
        placeholder={placeholder}
        value={value.text}
        readOnly={readOnly}
        onBlur={() => {
          offers.forEach((offer) => {
            offer.close();
          });
        }}
        onChange={(event) => {
          const { value: text, selectionStart: caret } = event.target;
          const next = typedText(value, text, caret);
          onValue(next);
          follow(next, caret);
        }}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing || offers.some((offer) => offer.onKey(event))) {
            return;
          }
          if (event.key === 'Escape' && onCancel !== undefined) {
            event.preventDefault();
            event.stopPropagation();
            onCancel();
            return;
          }
          if (event.key === 'Escape') {
            event.preventDefault();
            event.currentTarget.blur();
            return;
          }
          if (event.key === 'Enter' && !event.shiftKey) {
            event.preventDefault();
            if (!event.repeat) {
              onSubmit();
            }
          }
        }}
      />
    </div>
  );
}
