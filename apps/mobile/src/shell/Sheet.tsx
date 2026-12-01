import { Icon } from '@relay/ui';
import type { ReactNode } from 'react';
import { SheetLayer } from './SheetLayer';

export interface SheetProps {
  readonly title: string;
  readonly onClose: () => void;
  readonly children: ReactNode;
}

export function Sheet({ title, onClose, children }: SheetProps) {
  return (
    <SheetLayer label={title} className="m-sheet" onClose={onClose}>
      <header className="m-sheet-head">
        <h2>{title}</h2>
        <button type="button" className="m-sheet-close" aria-label="Zavrieť" onClick={onClose}>
          <Icon name="x" size={18} />
        </button>
      </header>
      {children}
    </SheetLayer>
  );
}
