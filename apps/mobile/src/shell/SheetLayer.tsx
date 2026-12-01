import { Sheet as ModalSheet, type SheetProps as ModalSheetProps } from '@relay/ui';
import { createPortal } from 'react-dom';
import { useModalSurface } from './modal-surfaces';
import { useReturnToOpener } from './use-return-to-opener';

export function SheetLayer(props: ModalSheetProps) {
  useReturnToOpener();
  const surface = useModalSurface();
  return createPortal(
    <div ref={surface}>
      <ModalSheet {...props} />
    </div>,
    document.body,
  );
}
