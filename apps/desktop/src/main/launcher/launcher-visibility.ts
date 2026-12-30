import { isLauncherEnabled } from '@relay/shared/domain';
import type { HiddenReason } from '../visibility/visibility-guard';

const LAUNCHER_HIDDEN_MESSAGE = 'T3 Code je v Relay skrytý.';

export const launcherHidden: HiddenReason = (settings) =>
  isLauncherEnabled(settings) ? null : LAUNCHER_HIDDEN_MESSAGE;
