import { type AnchorRect, cx, Icon, IconButton } from '@relay/ui';
import { useEffect, useRef, useState } from 'react';
import { EmojiPicker } from '../../emoji/EmojiPicker';
import { rectOf } from '../../folders/rect';
import { SmileIcon } from '../icons';
import {
  clearComposer,
  type ComposerTarget,
  patchComposer,
  useComposer,
} from '../state/composer-store';
import { useMessenger } from '../state/messenger-context';
import { ComposerNotice } from './ComposerNotice';
import {
  canSubmit,
  resendUncertain,
  type SendChatMessage,
  submitComposer,
} from './deliver-message';
import { insertEmoji } from './insert-emoji';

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
  const caret = useRef<number | null>(null);
  const [picker, setPicker] = useState<AnchorRect | null>(null);
  const locked = state.send.kind === 'sending' || state.send.kind === 'uncertain';
  useEffect(() => {
    if (autoFocus) {
      area.current?.focus();
    }
  }, [autoFocus]);
  useEffect(() => {
    const element = area.current;
    if (element === null || caret.current === null) {
      return;
    }
    element.focus();
    element.setSelectionRange(caret.current, caret.current);
    caret.current = null;
  }, [state.text]);
  const submit = () => {
    void submitComposer(send, target);
  };
  const pickEmoji = (name: string) => {
    const element = area.current;
    const start = element?.selectionStart ?? state.text.length;
    const end = element?.selectionEnd ?? state.text.length;
    const next = insertEmoji(state.text, name, start, end);
    caret.current = next.caret;
    patchComposer(target, { text: next.text });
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
      <textarea
        ref={area}
        rows={1}
        aria-label={label}
        placeholder={label}
        value={state.text}
        readOnly={locked}
        onChange={(event) => {
          patchComposer(target, { text: event.target.value, send: { kind: 'idle' } });
        }}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing) {
            return;
          }
          if (event.key === 'Escape') {
            event.preventDefault();
            event.currentTarget.blur();
            return;
          }
          if (event.key === 'Enter' && !event.shiftKey) {
            event.preventDefault();
            submit();
          }
        }}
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
        <button
          type="button"
          className="send"
          aria-label="Odoslať správu"
          title="Odoslať (Enter)"
          disabled={!canSubmit(state)}
          onClick={submit}
        >
          <Icon name="arrowUp" size={14} strokeWidth={1.9} />
        </button>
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
