import { type AnchorRect, Button, cx, Icon, IconButton } from '@relay/ui';
import { useEffect, useRef, useState } from 'react';
import { EmojiPicker } from '../../emoji/EmojiPicker';
import { rectOf } from '../../folders/rect';
import { isTyping } from '../../keyboard/key-handlers';
import { SmileIcon } from '../icons';
import { type MentionText, typedText } from '../mentions/mention-text';
import {
  clearComposer,
  type ComposerTarget,
  patchComposer,
  useComposer,
} from '../state/composer-store';
import { useMessenger } from '../state/messenger-context';
import { ComposerField } from './ComposerField';
import { ComposerNotice } from './ComposerNotice';
import {
  canSubmit,
  resendUncertain,
  type SendChatMessage,
  submitComposer,
} from './deliver-message';
import { insertEmoji } from './insert-emoji';
import { useCaretPlacement } from './use-caret-placement';

export interface MessageComposerProps {
  readonly target: ComposerTarget;
  readonly label: string;
  readonly alsoLabel: string | null;
  readonly autoFocus: boolean;
  readonly send: SendChatMessage;
}

export function MessageComposer({
  target,
  label,
  alsoLabel,
  autoFocus,
  send,
}: MessageComposerProps) {
  const { customEmoji } = useMessenger();
  const state = useComposer(target);
  const area = useRef<HTMLTextAreaElement>(null);
  const placeCaret = useCaretPlacement(area, state.text);
  const [picker, setPicker] = useState<AnchorRect | null>(null);
  const locked = state.send.kind === 'sending' || state.send.kind === 'uncertain';
  useEffect(() => {
    if (autoFocus && !isTyping(document.activeElement)) {
      area.current?.focus();
    }
  }, [autoFocus]);
  const submit = () => {
    void submitComposer(send, target);
  };
  const change = ({ text, mentions }: MentionText) => {
    patchComposer(target, { text, mentions, send: { kind: 'idle' } });
  };
  const complete = (value: MentionText, caret: number) => {
    placeCaret(caret);
    change(value);
  };
  const pickEmoji = (name: string) => {
    const element = area.current;
    const start = element?.selectionStart ?? state.text.length;
    const end = element?.selectionEnd ?? state.text.length;
    const { text, caret } = insertEmoji(state.text, name, start, end, customEmoji);
    complete(typedText(state, text, caret), caret);
  };
  return (
    <div className={cx('cm-cmp', state.send.kind === 'uncertain' && 'unsure')}>
      <ComposerNotice
        state={state}
        onResend={() => {
          void resendUncertain(send, target);
        }}
        onDiscard={() => {
          clearComposer(target);
        }}
      />
      <ComposerField
        area={area}
        label={label}
        placeholder={label}
        value={state}
        readOnly={locked}
        onValue={change}
        onComplete={complete}
        onSubmit={submit}
      />
      <div className="cm-cmp-f">
        <IconButton
          label="Vložiť emoji"
          disabled={locked}
          onClick={(event) => {
            setPicker(rectOf(event.currentTarget));
          }}
        >
          <SmileIcon />
        </IconButton>
        {alsoLabel === null ? null : (
          <label className="cm-also">
            <input
              type="checkbox"
              checked={state.alsoInChannel}
              disabled={locked}
              onChange={(event) => {
                patchComposer(target, { alsoInChannel: event.target.checked });
              }}
            />
            {alsoLabel}
          </label>
        )}
        <span className="sp" />
        {state.send.kind === 'sending' ? (
          <span className="cm-note" role="status">
            Odosielam…
          </span>
        ) : null}
        <Button
          variant="primary"
          className="cm-send"
          aria-label="Odoslať správu"
          title="Odoslať (Enter)"
          disabled={!canSubmit(state)}
          onClick={submit}
        >
          <Icon name="send" size={14} />
          Odoslať
        </Button>
      </div>
      {picker === null ? null : (
        <EmojiPicker
          anchor={picker}
          customEmoji={customEmoji}
          onPick={pickEmoji}
          onClose={() => {
            setPicker(null);
          }}
        />
      )}
    </div>
  );
}
