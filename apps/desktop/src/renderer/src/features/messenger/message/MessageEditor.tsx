import { describeError } from '@relay/client';
import { type ChatMessage, MAX_CHAT_TEXT_LENGTH } from '@relay/shared';
import { Button } from '@relay/ui';
import { useEffect, useRef, useState } from 'react';
import { ComposerField } from '../composer/ComposerField';
import { useCaretPlacement } from '../composer/use-caret-placement';
import { type MentionText, outgoingText } from '../mentions/mention-text';
import { useAnnouncedEdit } from '../state/edited-messages';
import { useMessageActions } from './message-actions';

export interface MessageEditorProps {
  readonly message: ChatMessage;
  readonly initial: MentionText;
  readonly onClose: () => void;
}

export function MessageEditor({ message, initial, onClose }: MessageEditorProps) {
  const { saveEdit } = useMessageActions();
  useAnnouncedEdit(message.id);
  const area = useRef<HTMLTextAreaElement>(null);
  const [original] = useState(() => outgoingText(initial));
  const [value, setValue] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const placeCaret = useCaretPlacement(area, value.text);
  const blank = value.text.trim() === '';
  useEffect(() => {
    const element = area.current;
    if (element === null) {
      return;
    }
    element.focus();
    element.setSelectionRange(element.value.length, element.value.length);
  }, []);
  const save = () => {
    const text = outgoingText(value);
    if (saving || blank) {
      return;
    }
    if (text === original) {
      onClose();
      return;
    }
    if (text.length > MAX_CHAT_TEXT_LENGTH) {
      setProblem(`správa je dlhšia ako ${String(MAX_CHAT_TEXT_LENGTH)} znakov`);
      return;
    }
    setSaving(true);
    setProblem(null);
    saveEdit(message, text).then(onClose, (error: unknown) => {
      setSaving(false);
      setProblem(describeError(error));
    });
  };
  return (
    <div className="cm-edit">
      <ComposerField
        area={area}
        label="Upraviť správu"
        value={value}
        readOnly={saving}
        onValue={setValue}
        onComplete={(next, caret) => {
          placeCaret(caret);
          setValue(next);
        }}
        onSubmit={save}
        onCancel={onClose}
      />
      {problem === null ? null : (
        <p className="cm-bad" role="alert">{`Úprava sa neuložila: ${problem}`}</p>
      )}
      <div className="cm-edit-f">
        <Button onClick={onClose} disabled={saving}>
          Zrušiť
        </Button>
        <Button variant="primary" onClick={save} disabled={saving || blank}>
          {saving ? 'Ukladám…' : 'Uložiť'}
        </Button>
      </div>
    </div>
  );
}
