import { Icon, Sheet as ModalSheet } from '@relay/ui';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useModalSurface } from './modal-surfaces';
import { useReturnToOpener } from './use-return-to-opener';

export interface SheetProps {
  readonly title: string;
  readonly onClose: () => void;
  readonly children: ReactNode;
}

export function Sheet({ title, onClose, children }: SheetProps) {
  useReturnToOpener();
  const surface = useModalSurface();
  return createPortal(
    <div ref={surface}>
      <ModalSheet label={title} className="m-sheet" onClose={onClose}>
        <header className="m-sheet-head">
          <h2>{title}</h2>
          <button type="button" className="m-sheet-close" aria-label="Zavrieť" onClick={onClose}>
            <Icon name="x" size={18} />
          </button>
        </header>
        {children}
      </ModalSheet>
    </div>,
    document.body,
  );
}
