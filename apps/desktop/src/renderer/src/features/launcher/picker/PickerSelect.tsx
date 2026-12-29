import { useId } from 'react';

export interface PickerOption {
  readonly value: string;
  readonly label: string;
}

export interface PickerSelectProps {
  readonly label: string;
  readonly options: readonly PickerOption[];
  readonly value: string | null;
  readonly emptyText: string;
  readonly disabled: boolean;
  readonly onChange: (value: string) => void;
}

export function PickerSelect({
  label,
  options,
  value,
  emptyText,
  disabled,
  onChange,
}: PickerSelectProps) {
  const id = useId();
  const empty = options.length === 0;
  return (
    <div className="lch-fld">
      <label htmlFor={id}>{label}</label>
      <select
        id={id}
        className="au-in"
        value={value ?? ''}
        disabled={disabled || empty}
        onChange={(event) => {
          onChange(event.target.value);
        }}
      >
        {empty ? <option value="">{emptyText}</option> : null}
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}
