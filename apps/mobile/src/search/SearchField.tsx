import { Icon } from '@relay/ui';
import type { RefObject } from 'react';

export interface SearchFieldProps {
  readonly field: RefObject<HTMLInputElement | null>;
  readonly text: string;
  readonly onChange: (text: string) => void;
}

export function SearchField({ field, text, onChange }: SearchFieldProps) {
  return (
    <div className="m-search">
      <Icon name="search" size={18} />
      <input
        ref={field}
        type="search"
        aria-label="Hľadať v pošte"
        placeholder="Odosielateľ alebo predmet"
        autoCapitalize="none"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="search"
        value={text}
        onChange={(event) => {
          onChange(event.target.value);
        }}
        onKeyDown={(event) => {
          if (event.key !== 'Enter' || event.nativeEvent.isComposing) {
            return;
          }
          event.currentTarget.blur();
        }}
      />
      {text === '' ? null : (
        <button
          type="button"
          className="m-search-clear"
          aria-label="Vymazať hľadanie"
          onClick={() => {
            onChange('');
            field.current?.focus();
          }}
        >
          <Icon name="x" size={16} />
        </button>
      )}
    </div>
  );
}
