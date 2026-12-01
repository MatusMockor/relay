import { type RefObject, useEffect, useLayoutEffect, useRef } from 'react';
import { cancelSwipe, type SwipeState } from '../mail/swipe/swipe-gesture';
import { isSwipeBlocked, watchInterruptions } from '../mail/swipe/swipe-interruptions';
import { goesBack, moveEdge, startEdge } from './edge-gesture';

interface Drag {
  readonly pointerId: number;
  readonly x: number;
  readonly y: number;
  readonly listeners: AbortController;
  state: SwipeState;
}

const show = (layer: HTMLElement | null, { phase, dx }: SwipeState): void => {
  if (layer === null) {
    return;
  }
  const dragging = phase === 'swiping';
  layer.toggleAttribute('data-dragging', dragging);
  if (!dragging) {
    layer.style.removeProperty('--back-x');
    return;
  }
  layer.style.setProperty('--back-x', `${String(dx)}px`);
};

const attachDrag = (
  strip: HTMLElement,
  layerOf: () => HTMLElement | null,
  onBack: () => void,
): (() => void) => {
  const attached = new AbortController();
  let drag: Drag | null = null;

  const moveTo = (current: Drag, state: SwipeState): void => {
    current.state = state;
    show(layerOf(), state);
  };
  const track = (current: Drag, { clientX, clientY }: PointerEvent): void => {
    const started = current.state.phase === 'swiping';
    const next = isSwipeBlocked(strip)
      ? cancelSwipe()
      : moveEdge(current.state, clientX - current.x, clientY - current.y);
    moveTo(current, next);
    if (started || next.phase !== 'swiping' || !('setPointerCapture' in strip)) {
      return;
    }
    strip.setPointerCapture(current.pointerId);
  };
  const listen = (current: Drag): void => {
    const { signal } = current.listeners;
    const interrupt = (): void => {
      moveTo(current, cancelSwipe());
    };
    const own = (handle: (event: PointerEvent) => void) => {
      return (event: PointerEvent): void => {
        if (event.pointerId !== current.pointerId) {
          return;
        }
        handle(event);
      };
    };
    const onMove = own((event) => {
      track(current, event);
    });
    const onUp = own((event) => {
      track(current, event);
      const back = goesBack(current.state);
      current.listeners.abort();
      interrupt();
      if (!back) {
        return;
      }
      onBack();
    });
    const onCancel = own(() => {
      current.listeners.abort();
      interrupt();
    });
    const onLostCapture = own(({ target }) => {
      if (target !== strip) {
        return;
      }
      interrupt();
    });
    window.addEventListener('pointermove', onMove, { signal });
    window.addEventListener('pointerup', onUp, { signal });
    window.addEventListener('pointercancel', onCancel, { signal });
    window.addEventListener('pointerdown', interrupt, { signal, capture: true });
    strip.addEventListener('lostpointercapture', onLostCapture, { signal });
    watchInterruptions(strip, signal, interrupt);
  };
  const onDown = ({ isPrimary, button, pointerId, clientX, clientY }: PointerEvent): void => {
    if (!isPrimary || button !== 0) {
      return;
    }
    drag?.listeners.abort();
    const state = isSwipeBlocked(strip) ? cancelSwipe() : startEdge(clientX);
    drag = { pointerId, x: clientX, y: clientY, listeners: new AbortController(), state };
    listen(drag);
  };

  strip.addEventListener('pointerdown', onDown, { signal: attached.signal });
  return () => {
    attached.abort();
    drag?.listeners.abort();
  };
};

export const useEdgeDrag = (
  layer: RefObject<HTMLElement | null>,
  onBack: () => void,
): RefObject<HTMLDivElement | null> => {
  const ref = useRef<HTMLDivElement>(null);
  const latest = useRef(onBack);
  useLayoutEffect(() => {
    latest.current = onBack;
  }, [onBack]);
  useEffect(() => {
    const strip = ref.current;
    if (strip === null) {
      return undefined;
    }
    return attachDrag(
      strip,
      () => layer.current,
      () => {
        latest.current();
      },
    );
  }, [layer]);
  return ref;
};
