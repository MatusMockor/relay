import { Icon } from '@relay/ui';
import type { ReactNode } from 'react';

export interface SheetChoiceProps {
  readonly icon: ReactNode;
  readonly label: string;
  readonly selected: boolean;
  readonly onSelect: () => void;
}

export function SheetChoice({ icon, label, selected, onSelect }: SheetChoiceProps) {
  return (
    <button type="button" className="m-choice" aria-pressed={selected} onClick={onSelect}>
      <span className="m-choice-icon">{icon}</span>
      <span className="m-choice-label">{label}</span>
      {selected ? <Icon name="check" size={18} /> : null}
    </button>
  );
}
