import type { ExceptionKind } from './exception-copy';
import { type ExceptionCatalog, labelOptionText } from './exception-display';

export interface ExceptionValuePickerProps {
  readonly kind: ExceptionKind;
  readonly value: string;
  readonly catalog: ExceptionCatalog;
  readonly disabled: boolean;
  readonly onChange: (value: string) => void;
}

interface Choice {
  readonly id: string;
  readonly text: string;
}

const choicesOf = (kind: ExceptionKind, catalog: ExceptionCatalog): readonly Choice[] => {
  if (kind === 'folder') {
    return catalog.labels.map((label) => ({ id: label.id, text: labelOptionText(label, catalog) }));
  }
  return catalog.splits.map((split) => ({ id: split.id, text: split.name }));
};

export function ExceptionValuePicker({
  kind,
  value,
  catalog,
  disabled,
  onChange,
}: ExceptionValuePickerProps) {
  if (kind === 'sender') {
    return (
      <input
        className="au-in ntf-value"
        type="email"
        aria-label="E-mail odosielateľa"
        placeholder="alerts@sentry.io"
        autoComplete="off"
        spellCheck={false}
        value={value}
        disabled={disabled}
        onChange={(event) => {
          onChange(event.target.value);
        }}
      />
    );
  }
  const choices = choicesOf(kind, catalog);
  const label = kind === 'folder' ? 'Priečinok' : 'Split';
  return (
    <select
      className="au-in ntf-value"
      aria-label={label}
      value={value}
      disabled={disabled}
      onChange={(event) => {
        onChange(event.target.value);
      }}
    >
      <option value="" disabled>
        {choices.length === 0 ? `Žiadny ${label.toLowerCase()}` : `Vyber ${label.toLowerCase()}`}
      </option>
      {choices.map((choice) => (
        <option key={choice.id} value={choice.id}>
          {choice.text}
        </option>
      ))}
    </select>
  );
}
