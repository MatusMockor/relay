import { type RefObject, useEffect } from 'react';
import { SheetLayer } from '../shell/SheetLayer';

export interface DiscardDialogProps {
  readonly returnTo: RefObject<HTMLElement | null>;
  readonly onKeep: () => void;
  readonly onDiscard: () => void;
}

const TITLE = 'Zahodiť rozpísaný mail?';

export function DiscardDialog({ returnTo, onKeep, onDiscard }: DiscardDialogProps) {
  useEffect(
    () => () => {
      returnTo.current?.focus({ preventScroll: true });
    },
    [returnTo],
  );
  return (
    <SheetLayer role="alertdialog" label={TITLE} className="m-sheet m-discard" onClose={onKeep}>
      <h2>{TITLE}</h2>
      <p>Koncept sa neuloží.</p>
      <button type="button" className="m-discard-keep" autoFocus onClick={onKeep}>
        Pokračovať v písaní
      </button>
      <button type="button" className="m-discard-drop" onClick={onDiscard}>
        Zahodiť
      </button>
    </SheetLayer>
  );
}
