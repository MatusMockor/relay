import { describeError } from '@relay/client';
import type { ChatMessage } from '@relay/shared';
import { Button } from '@relay/ui';
import { useEffect, useRef, useState } from 'react';
import { hasRichContent } from './rich-content';
import { useMessageActions } from './message-actions';

export interface MessageEditorProps {
  readonly message: ChatMessage;
  readonly onClose: () => void;
}

export function MessageEditor({ message, onClose }: MessageEditorProps) {
  const { saveEdit } = useMessageActions();
  const area = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState(message.text);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const blank = text.trim() === '';
  useEffect(() => {
    const element = area.current;
    if (element === null) {
      return;
    }
    element.focus();
    element.setSelectionRange(element.value.length, element.value.length);
  }, []);
  const save = () => {
    if (saving || blank) {
      return;
    }
    if (text === message.text) {
      onClose();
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
      <textarea
        ref={area}
        rows={1}
        aria-label="Upraviť správu"
        value={text}
        readOnly={saving}
        onChange={(event) => {
          setText(event.target.value);
        }}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing) {
            return;
          }
          if (event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            onClose();
            return;
          }
          if (event.key === 'Enter' && !event.shiftKey) {
            event.preventDefault();
            save();
          }
        }}
      />
      {hasRichContent(message.blocks) ? (
        <p className="cm-note">Po úprave sa stratí formátovanie a zmienky.</p>
      ) : null}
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
