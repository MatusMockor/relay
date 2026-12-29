export const TOOLBAR_WIDTH = 236;
export const TOOLBAR_HEIGHT = 32;
const GAP = 6;
const EDGE = 8;

export interface ToolbarPosition {
  readonly left: number;
  readonly top: number;
}

type Box = Pick<DOMRect, 'left' | 'right' | 'top' | 'bottom'>;

const clamp = (value: number, low: number, high: number): number =>
  Math.max(low, Math.min(value, high));

export const toolbarPosition = (selection: Box, log: Box, pane: Box): ToolbarPosition | null => {
  if (selection.bottom < log.top || selection.top > log.bottom) {
    return null;
  }
  const above = selection.top - TOOLBAR_HEIGHT - GAP;
  const below = Math.min(selection.bottom + GAP, log.bottom - TOOLBAR_HEIGHT - GAP);
  const center = (selection.left + selection.right - TOOLBAR_WIDTH) / 2 - pane.left;
  return {
    left: clamp(center, EDGE, Math.max(EDGE, pane.right - pane.left - TOOLBAR_WIDTH - EDGE)),
    top: (above >= log.top ? above : below) - pane.top,
  };
};
