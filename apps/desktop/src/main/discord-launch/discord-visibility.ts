import { isSourceVisible } from '@relay/shared/domain';
import { launcherHidden } from '../launcher/launcher-visibility';
import type { HiddenReason } from '../visibility/visibility-guard';

const DISCORD_HIDDEN_MESSAGE = 'Discord je v Relay skrytý.';

export const discordHidden: HiddenReason = (settings) =>
  isSourceVisible(settings, 'discord') ? null : DISCORD_HIDDEN_MESSAGE;

export const discordLaunchHidden: HiddenReason = (settings) =>
  discordHidden(settings) ?? launcherHidden(settings);
