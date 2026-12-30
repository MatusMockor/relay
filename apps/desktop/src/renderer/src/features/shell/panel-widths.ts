import type { UiState } from '../../state/ui-store';
import { LIMITS } from './layout-model';

type PanelWidths = UiState['widths'];

const EARLIER_SIDEBAR_DEFAULTS: ReadonlySet<number> = new Set([214, 232]);

export const DEFAULT_WIDTHS: PanelWidths = {
  sidebar: LIMITS.sidebar.initial,
  rightPanel: LIMITS.rightPanel.initial,
};

export const storedWidths = ({ sidebar, rightPanel }: PanelWidths): PanelWidths => ({
  sidebar: EARLIER_SIDEBAR_DEFAULTS.has(sidebar) ? DEFAULT_WIDTHS.sidebar : sidebar,
  rightPanel,
});
