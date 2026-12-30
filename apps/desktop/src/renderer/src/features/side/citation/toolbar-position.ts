export const TOOLBAR_WIDTH = 236;
export const TOOLBAR_HEIGHT = 32;
const GAP = 6;
const EDGE = 8;

export interface ToolbarPosition {
  readonly left: number;
  readonly top: number;
}

export type Box = Pick<DOMRect, 'left' | 'right' | 'top' | 'bottom'>;

const clamp = (value: number, low: number, high: number): number =>
  Math.max(low, Math.min(value, high));

export const toolbarPosition = (
  selection: Box,
  log: Box,
  pane: Box,
  width = TOOLBAR_WIDTH,
): ToolbarPosition | null => {
  if (selection.bottom < log.top || selection.top > log.bottom) {
    return null;
  }
  const above = selection.top - TOOLBAR_HEIGHT - GAP;
  const below = Math.min(selection.bottom + GAP, log.bottom - TOOLBAR_HEIGHT - GAP);
  const center = (selection.left + selection.right - width) / 2 - pane.left;
  return {
    left: clamp(center, EDGE, Math.max(EDGE, pane.right - pane.left - width - EDGE)),
    top: (above >= log.top ? above : below) - pane.top,
  };
};
