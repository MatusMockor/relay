import { type RefObject, useId } from 'react';
import type { CompletedText } from '../../emoji/emoji-completion';
import { completionOptionId, EmojiCompletionList } from '../../emoji/EmojiCompletionList';
import { readPreferredSkinTone } from '../../emoji/preferred-skin-tone';
import { useMessenger } from '../state/messenger-context';
import { useEmojiCompletion } from './use-emoji-completion';

export interface ComposerFieldProps {
  readonly area: RefObject<HTMLTextAreaElement | null>;
  readonly label: string;
  readonly text: string;
  readonly readOnly: boolean;
  readonly onText: (text: string) => void;
  readonly onComplete: (next: CompletedText) => void;
  readonly onSubmit: () => void;
}

export function ComposerField({
  area,
  label,
  text,
  readOnly,
  onText,
  onComplete,
  onSubmit,
}: ComposerFieldProps) {
  const { customEmoji } = useMessenger();
  const listId = useId();
  const offer = useEmojiCompletion({ text, customEmoji, onComplete });
  const open = offer.completion !== null;
  return (
    <div className="cm-field">
      {offer.completion === null ? null : (
        <EmojiCompletionList
          id={listId}
          completion={offer.completion}
          active={offer.active}
          tone={readPreferredSkinTone()}
          customEmoji={customEmoji}
          onActive={offer.setActive}
          onPick={offer.pick}
        />
      )}
      <textarea
        ref={area}
        rows={1}
        aria-label={label}
        aria-autocomplete="list"
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open ? completionOptionId(listId, offer.active) : undefined}
        placeholder={label}
        value={text}
        readOnly={readOnly}
        onBlur={offer.close}
        onChange={(event) => {
          onText(event.target.value);
          offer.follow(event.target.value, event.target.selectionStart);
        }}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing || offer.onKey(event)) {
            return;
          }
          if (event.key === 'Escape') {
            event.preventDefault();
            event.currentTarget.blur();
            return;
          }
          if (event.key === 'Enter' && !event.shiftKey) {
            event.preventDefault();
            onSubmit();
          }
        }}
      />
    </div>
  );
}
