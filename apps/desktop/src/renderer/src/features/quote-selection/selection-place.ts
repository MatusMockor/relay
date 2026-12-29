import { type Box, type ToolbarPosition, toolbarPosition } from '../side/citation/toolbar-position';

export interface SelectionPlace {
  readonly selection: Box;
  readonly view: Box;
}

const SCROLLERS = '.t-scroll, .cm-list';

const windowBox = (): Box => ({
  left: 0,
  top: 0,
  right: window.innerWidth,
  bottom: window.innerHeight,
});

const viewOf = (element: Element): Box =>
  element.closest(SCROLLERS)?.getBoundingClientRect() ?? windowBox();

const shifted = (box: Box, { left, top }: Pick<Box, 'left' | 'top'>): Box => ({
  left: box.left + left,
  right: box.right + left,
  top: box.top + top,
  bottom: box.bottom + top,
});

export const placeOf = (root: Element, range: Range): SelectionPlace => {
  const frame = root.ownerDocument.defaultView?.frameElement ?? null;
  const box = range.getBoundingClientRect();
  if (frame === null) {
    return { selection: box, view: viewOf(root) };
  }
  return { selection: shifted(box, frame.getBoundingClientRect()), view: viewOf(frame) };
};

export const positionIn = (
  { selection, view }: SelectionPlace,
  width: number,
): ToolbarPosition | null => toolbarPosition(selection, view, windowBox(), width);
