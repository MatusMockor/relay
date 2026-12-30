import type { UiState } from '../../state/ui-store';
import { rightPanelOf, type RightPanelState } from '../side/right-panel-state';

export const LIMITS = {
  sidebar: { min: 180, max: 360, initial: 214, cut: 120 },
  rightPanel: { min: 260, max: 520, initial: 300, cut: 200 },
} as const;
export const MIN_MIDDLE = 420;
export const COMFORTABLE_MIDDLE = 500;

type LayoutState = RightPanelState & Pick<UiState, 'leftUser' | 'widths'>;

export interface LayoutModel {
  readonly narrow: boolean;
  readonly leftVisible: boolean;
  readonly sidebar: number;
  readonly rightPanel: number;
}

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

export const isNarrow = (viewport: number, leftUser: boolean | null): boolean => {
  const left = leftUser === false ? 0 : LIMITS.sidebar.initial;
  return viewport < left + LIMITS.rightPanel.initial + COMFORTABLE_MIDDLE;
};

const fitsBoth = (viewport: number): boolean =>
  viewport >= LIMITS.sidebar.min + LIMITS.rightPanel.min + MIN_MIDDLE;

const showsLeft = (viewport: number, leftUser: boolean | null, rightOpen: boolean): boolean => {
  if (leftUser !== null) {
    return leftUser;
  }
  return rightOpen ? fitsBoth(viewport) : viewport >= LIMITS.sidebar.min + MIN_MIDDLE;
};

export const layoutOf = (viewport: number, state: LayoutState): LayoutModel => {
  const { leftUser, widths } = state;
  const narrow = isNarrow(viewport, leftUser);
  const wantsRight = rightPanelOf(state, narrow).open;
  const leftVisible = showsLeft(viewport, leftUser, wantsRight);
  const showsRight = wantsRight && (!leftVisible || fitsBoth(viewport));
  const sidebar = leftVisible ? clamp(widths.sidebar, LIMITS.sidebar.min, LIMITS.sidebar.max) : 0;
  const rightPanel = showsRight
    ? clamp(widths.rightPanel, LIMITS.rightPanel.min, LIMITS.rightPanel.max)
    : 0;
  const over = Math.max(0, sidebar + rightPanel + MIN_MIDDLE - viewport);
  const rightCut = showsRight ? Math.min(over, rightPanel - LIMITS.rightPanel.min) : 0;
  const leftCut = leftVisible ? Math.min(over - rightCut, sidebar - LIMITS.sidebar.min) : 0;
  return {
    narrow,
    leftVisible,
    sidebar: sidebar - leftCut,
    rightPanel: rightPanel - rightCut,
  };
};
