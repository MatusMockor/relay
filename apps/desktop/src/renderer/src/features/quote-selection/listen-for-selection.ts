import { runCitationKey } from '../side/citation/citation-keys';
import { askAboutSelection } from './ask-about-selection';
import { positionIn } from './selection-place';
import {
  hideSelection,
  hideSelectionOf,
  publishSelection,
  repositionSelection,
  useSelectionStore,
} from './selection-store';
import { readSelection } from './source-selection';

export const ASK_BAR = 'ask-bar';

const KEYS: ReadonlyMap<string, () => void> = new Map([
  ['q', askAboutSelection],
  ['escape', hideSelection],
]);

const isInBar = (target: EventTarget | null): boolean =>
  target instanceof Element && target.closest(`.${ASK_BAR}`) !== null;

const onKeyDown = (event: KeyboardEvent): void => {
  const { selected } = useSelectionStore.getState();
  if (selected === null || positionIn(selected.place, 0) === null) {
    return;
  }
  runCitationKey(event, KEYS);
};

const listen = <Type extends keyof WindowEventMap>(
  target: Pick<Window, 'addEventListener' | 'removeEventListener'> | Document,
  type: Type,
  handler: (event: WindowEventMap[Type]) => void,
  options: AddEventListenerOptions = {},
): (() => void) => {
  const listener = handler as EventListener;
  target.addEventListener(type, listener, { ...options, capture: true });
  return () => {
    target.removeEventListener(type, listener, { capture: true });
  };
};

export const listenForSelection = (view: Window): (() => void) => {
  const owner = view.document;
  const drag = { active: false, changed: false };
  const read = () => {
    publishSelection(owner, readSelection(owner));
  };
  const onChange = () => {
    if (drag.active) {
      drag.changed = true;
      return;
    }
    read();
  };
  const onPress = (event: PointerEvent) => {
    if (isInBar(event.target)) {
      return;
    }
    drag.active = event.button === 0;
    drag.changed = false;
    hideSelection();
  };
  const onRelease = () => {
    const { active, changed } = drag;
    drag.active = false;
    if (active && changed) {
      read();
    }
  };
  const stops = [
    listen(owner, 'selectionchange', onChange),
    listen(owner, 'pointerdown', onPress),
    listen(owner, 'pointerup', onRelease),
    listen(owner, 'pointercancel', onRelease),
    listen(owner, 'keydown', onKeyDown),
    listen(owner, 'scroll', repositionSelection, { passive: true }),
    listen(view, 'resize', repositionSelection),
  ];
  return () => {
    stops.forEach((stop) => {
      stop();
    });
    hideSelectionOf(owner);
  };
};
