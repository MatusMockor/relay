import {
  cancelSwipe,
  endSwipe,
  moveSwipe,
  startSwipe,
  type SwipeResult,
  type SwipeState,
  swipeResult,
} from '@relay/client/mobile';
import { type RefObject, useEffect, useLayoutEffect, useRef } from 'react';
import { isSwipeBlocked, watchInterruptions } from './swipe-interruptions';

interface Gesture {
  readonly pointerId: number;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly listeners: AbortController;
  state: SwipeState;
  swiped: boolean;
}

const CLICK_GUARD_MS = 500;
const COMMIT_HOLD_MS = 400;

const rest = (surface: HTMLElement): void => {
  surface.style.removeProperty('--swipe-x');
  delete surface.dataset.swipe;
  delete surface.dataset.armed;
};

const follow = (surface: HTMLElement, dx: number, width: number): void => {
  surface.style.setProperty('--swipe-x', `${String(dx)}px`);
  surface.dataset.swipe = dx > 0 ? 'done' : 'remind';
  surface.toggleAttribute('data-armed', swipeResult(dx, width) !== null);
};

const capture = (surface: HTMLElement, pointerId: number): void => {
  if (!('setPointerCapture' in surface)) {
    return;
  }
  surface.setPointerCapture(pointerId);
};

const attachSwipe = (
  surface: HTMLElement,
  onCommit: (result: SwipeResult) => void,
): (() => void) => {
  const attached = new AbortController();
  let gesture: Gesture | null = null;
  let holding: ReturnType<typeof setTimeout> | undefined;
  let blockClicksUntil = 0;

  const cancel = (current: Gesture): void => {
    current.state = cancelSwipe();
    rest(surface);
  };
  const finish = (current: Gesture, { timeStamp }: Event): void => {
    current.listeners.abort();
    gesture = null;
    blockClicksUntil = current.swiped ? timeStamp + CLICK_GUARD_MS : 0;
  };
  const track = (current: Gesture, { clientX, clientY }: PointerEvent): void => {
    if (isSwipeBlocked(surface)) {
      cancel(current);
      return;
    }
    current.state = moveSwipe(current.state, clientX - current.x, clientY - current.y);
    if (current.state.phase !== 'swiping') {
      return;
    }
    current.swiped = true;
    follow(surface, current.state.dx, current.width);
  };
  const onMove = (current: Gesture, event: PointerEvent): void => {
    const captured = current.swiped;
    track(current, event);
    if (captured || !current.swiped) {
      return;
    }
    capture(surface, current.pointerId);
  };
  const onLostCapture = (current: Gesture, { target }: PointerEvent): void => {
    if (target !== surface) {
      return;
    }
    cancel(current);
  };
  const onUp = (current: Gesture, event: PointerEvent): void => {
    track(current, event);
    const { state, result } = endSwipe(current.state, current.width);
    current.state = state;
    finish(current, event);
    if (result !== 'done') {
      rest(surface);
    }
    if (result === null) {
      return;
    }
    if (result === 'done') {
      holding = setTimeout(() => {
        rest(surface);
      }, COMMIT_HOLD_MS);
    }
    onCommit(result);
  };
  const onCancel = (current: Gesture, event: PointerEvent): void => {
    cancel(current);
    finish(current, event);
  };
  const listen = (current: Gesture): void => {
    const { signal } = current.listeners;
    const own = (handle: (current: Gesture, event: PointerEvent) => void) => {
      return (event: PointerEvent): void => {
        if (event.pointerId !== current.pointerId) {
          return;
        }
        handle(current, event);
      };
    };
    window.addEventListener('pointermove', own(onMove), { signal });
    window.addEventListener('pointerup', own(onUp), { signal });
    window.addEventListener('pointercancel', own(onCancel), { signal });
    surface.addEventListener('lostpointercapture', own(onLostCapture), { signal });
    const interrupt = (): void => {
      cancel(current);
    };
    window.addEventListener('pointerdown', interrupt, { signal, capture: true });
    watchInterruptions(surface, signal, interrupt);
  };
  const onDown = ({ isPrimary, button, pointerId, clientX, clientY }: PointerEvent): void => {
    if (!isPrimary || button !== 0) {
      return;
    }
    clearTimeout(holding);
    gesture?.listeners.abort();
    rest(surface);
    gesture = {
      pointerId,
      x: clientX,
      y: clientY,
      width: surface.offsetWidth,
      listeners: new AbortController(),
      state: startSwipe(clientX),
      swiped: false,
    };
    listen(gesture);
  };
  const onClick = (event: MouseEvent): void => {
    if (event.detail === 0) {
      return;
    }
    const blocked = gesture?.swiped === true || event.timeStamp < blockClicksUntil;
    blockClicksUntil = 0;
    if (!blocked) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
  };

  surface.addEventListener('pointerdown', onDown, { signal: attached.signal });
  surface.addEventListener('click', onClick, { signal: attached.signal, capture: true });
  return () => {
    attached.abort();
    gesture?.listeners.abort();
    clearTimeout(holding);
  };
};

export const useRowSwipe = (
  onCommit: (result: SwipeResult) => void,
): RefObject<HTMLDivElement | null> => {
  const ref = useRef<HTMLDivElement>(null);
  const latest = useRef(onCommit);
  useLayoutEffect(() => {
    latest.current = onCommit;
  }, [onCommit]);
  useEffect(() => {
    const surface = ref.current;
    if (surface === null) {
      return undefined;
    }
    return attachSwipe(surface, (result) => {
      latest.current(result);
    });
  }, []);
  return ref;
};
