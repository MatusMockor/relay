import { Icon, Popover } from '@relay/ui';
import { useId } from 'react';
import { CompletionListbox, completionOptionId } from '../../emoji/CompletionListbox';
import { useActiveOptionScroll } from '../../search/use-active-option-scroll';
import type { FilterOption } from './filter-options';
import { useFilterList } from './use-filter-list';

export interface FilterSelectProps {
  readonly label: string;
  readonly options: readonly FilterOption[];
  readonly value: string | null;
  readonly placeholder: string;
  readonly emptyText: string;
  readonly disabled: boolean;
  readonly onChange: (value: string) => void;
}

const optionRow = ({ label, description }: FilterOption) => (
  <>
    <span className="lch-opt">{label}</span>
    {description === null ? null : <small>{description}</small>}
  </>
);

export function FilterSelect(props: FilterSelectProps) {
  const { label, options, value, placeholder, emptyText, disabled, onChange } = props;
  const id = useId();
  const listId = `${id}-list`;
  const { field, input, list, shown, show, close, pick, setActive, onKey } = useFilterList(
    options,
    value,
    onChange,
  );
  const activeId =
    list === null || shown.length === 0 ? undefined : completionOptionId(listId, list.active);
  useActiveOptionScroll(activeId);
  const empty = options.length === 0;
  const open = () => {
    input.current?.focus();
    show('');
  };
  const chosen = options.find((option) => option.value === value) ?? null;
  const description = chosen?.description ?? null;
  const hint = empty ? emptyText : (chosen?.label ?? placeholder);
  return (
    <div className="lch-fld">
      <label htmlFor={id}>{label}</label>
      <div ref={field} className="au-in lch-pick" onClick={disabled || empty ? undefined : open}>
        <input
          ref={input}
          id={id}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={list !== null}
          aria-controls={list === null ? undefined : listId}
          aria-activedescendant={activeId}
          autoComplete="off"
          spellCheck={false}
          disabled={disabled || empty}
          placeholder={hint}
          value={list === null ? (chosen?.label ?? '') : list.query}
          onChange={(event) => {
            show(event.target.value);
          }}
          onFocus={(event) => {
            event.target.select();
          }}
          onBlur={close}
          onKeyDown={(event) => {
            if (list === null && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
              event.preventDefault();
              show('');
            }
          }}
        />
        {list === null && description !== null ? <small>{description}</small> : null}
        <Icon name="down" size={12} />
      </div>
      {list === null ? null : (
        <Popover
          anchor={list.anchor}
          label={`Možnosti: ${label}`}
          className="lch-pop"
          width={list.anchor.right - list.anchor.left}
          onClose={close}
          onKey={onKey}
        >
          {shown.length === 0 ? (
            <p className="lch-none" role="status">
              Nič sa nenašlo
            </p>
          ) : (
            <CompletionListbox
              id={listId}
              label={label}
              options={shown}
              active={list.active}
              keyOf={(option) => option.value}
              onActive={setActive}
              onPick={pick}
              renderOption={optionRow}
            />
          )}
        </Popover>
      )}
    </div>
  );
}
