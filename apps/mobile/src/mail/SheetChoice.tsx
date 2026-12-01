import { Icon } from '@relay/ui';
import type { ReactNode } from 'react';

export interface SheetChoiceProps {
  readonly icon: ReactNode;
  readonly label: string;
  readonly detail?: string;
  readonly spokenLabel?: string;
  readonly selected?: boolean;
  readonly onSelect: () => void;
}

export function SheetChoice({
  icon,
  label,
  detail,
  spokenLabel,
  selected,
  onSelect,
}: SheetChoiceProps) {
  return (
    <button
      type="button"
      className="m-choice"
      aria-label={spokenLabel}
      aria-pressed={selected}
      onClick={onSelect}
    >
      <span className="m-choice-icon">{icon}</span>
      <span className="m-choice-label">{label}</span>
      {detail === undefined ? null : <span className="m-choice-detail">{detail}</span>}
      {selected === true ? <Icon name="check" size={18} /> : null}
    </button>
  );
}
