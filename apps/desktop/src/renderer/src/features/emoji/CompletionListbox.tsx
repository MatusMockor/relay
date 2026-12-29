import { cx } from '@relay/ui';
import type { ReactNode } from 'react';
import './emoji.css';

export interface CompletionListboxProps<Option> {
  readonly id: string;
  readonly label: string;
  readonly options: readonly Option[];
  readonly active: number;
  readonly keyOf: (option: Option) => string;
  readonly onActive: (index: number) => void;
  readonly onPick: (option: Option) => void;
  readonly renderOption: (option: Option) => ReactNode;
}

export const completionOptionId = (listId: string, index: number): string => `${listId}-${index}`;

export function CompletionListbox<Option>({
  id,
  label,
  options,
  active,
  keyOf,
  onActive,
  onPick,
  renderOption,
}: CompletionListboxProps<Option>) {
  return (
    <div id={id} className="ecl" role="listbox" aria-label={label}>
      {options.map((option, index) => (
        <button
          key={keyOf(option)}
          id={completionOptionId(id, index)}
          type="button"
          role="option"
          tabIndex={-1}
          aria-selected={index === active}
          className={cx('ecl-item', index === active && 'on')}
          onMouseDown={(event) => {
            event.preventDefault();
          }}
          onMouseMove={() => {
            onActive(index);
          }}
          onClick={() => {
            onPick(option);
          }}
        >
          {renderOption(option)}
        </button>
      ))}
    </div>
  );
}
