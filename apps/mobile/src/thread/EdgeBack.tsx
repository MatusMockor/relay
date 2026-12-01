import type { RefObject } from 'react';
import { useEdgeDrag } from './use-edge-drag';

export interface EdgeBackProps {
  readonly layer: RefObject<HTMLElement | null>;
  readonly onBack: () => void;
}

export function EdgeBack({ layer, onBack }: EdgeBackProps) {
  const strip = useEdgeDrag(layer, onBack);
  return <div ref={strip} className="m-edge" aria-hidden="true" />;
}
