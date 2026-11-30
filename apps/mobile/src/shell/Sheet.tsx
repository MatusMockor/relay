import { Icon, Sheet as ModalSheet } from '@relay/ui';
import { type ReactNode, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useModalSurface } from './modal-surfaces';
import { currentControl } from './pressed-control';

export interface SheetProps {
  readonly title: string;
  readonly onClose: () => void;
  readonly children: ReactNode;
}

const useReturnToOpener = (): void => {
  const [opener] = useState(currentControl);
  useEffect(
    () => () => {
      if (opener?.isConnected !== true || document.activeElement !== document.body) {
        return;
      }
      opener.focus({ preventScroll: true });
    },
    [opener],
  );
};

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
