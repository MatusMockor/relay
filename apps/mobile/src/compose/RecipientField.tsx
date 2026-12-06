import { entriesOf, mergeEntries, parseRecipients } from '@relay/client';
import { hasSeparator, splitRecipientText } from '@relay/client/mobile';
import type { Address } from '@relay/shared';
import { type ClipboardEvent, type KeyboardEvent, type RefObject, useId } from 'react';
import { isUsingPointer } from '../shell/pressed-control';
import { FieldNote } from './FieldNote';
import { RecipientChip } from './RecipientChip';

export interface RecipientFieldProps {
  readonly field: RefObject<HTMLInputElement | null>;
  readonly to: readonly Address[];
  readonly text: string;
  readonly problem: string | null;
  readonly onChange: (to: readonly Address[], text: string) => void;
  readonly onNext: () => void;
}

export function RecipientField(props: RecipientFieldProps) {
  const { field, to, text, problem, onChange, onNext } = props;
  const id = useId();
  const noteId = `${id}-note`;
  const entries = entriesOf(to);

  const add = (finished: string, rest: string): void => {
    const merged = mergeEntries(entries, parseRecipients(finished));
    onChange(
      merged.map(({ address }) => address),
      rest,
    );
  };
  const type = (value: string): void => {
    const { finished, rest } = splitRecipientText(value);
    add(finished, rest);
  };
  const remove = (index: number): void => {
    onChange(
      to.filter((_address, position) => position !== index),
      text,
    );
    if (isUsingPointer()) {
      return;
    }
    field.current?.focus();
  };
  const onPaste = (event: ClipboardEvent<HTMLInputElement>): void => {
    const pasted = event.clipboardData.getData('text');
    if (!hasSeparator(pasted)) {
      return;
    }
    event.preventDefault();
    const { selectionStart, selectionEnd } = event.currentTarget;
    const start = selectionStart ?? text.length;
    add(`${text.slice(0, start)}${pasted}${text.slice(selectionEnd ?? start)}`, '');
  };
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.nativeEvent.isComposing) {
      return;
    }
    if (event.key === 'Backspace' && text === '') {
      onChange(to.slice(0, -1), '');
      return;
    }
    if (event.key !== 'Enter') {
      return;
    }
    event.preventDefault();
    if (text.trim() === '') {
      onNext();
      return;
    }
    add(text, '');
  };

  return (
    <div className="m-field m-recipients">
      <label htmlFor={id}>Komu</label>
      <div className="m-recipients-scroll">
        <div className="m-chips">
          {entries.map((entry, index) => (
            <RecipientChip
              key={entry.address.email.toLowerCase()}
              entry={entry}
              onRemove={() => {
                remove(index);
              }}
            />
          ))}
          <input
            ref={field}
            id={id}
            type="text"
            inputMode="email"
            autoCapitalize="none"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="next"
            placeholder=" "
            aria-invalid={problem === null ? undefined : true}
            aria-describedby={problem === null ? undefined : noteId}
            value={text}
            onChange={(event) => {
              type(event.target.value);
            }}
            onBlur={() => {
              if (text === '') {
                return;
              }
              add(text, '');
            }}
            onPaste={onPaste}
            onKeyDown={onKeyDown}
          />
        </div>
      </div>
      {problem === null ? null : <FieldNote id={noteId} text={problem} />}
    </div>
  );
}
