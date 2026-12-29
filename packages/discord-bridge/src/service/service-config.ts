import type { BridgeConfig } from '../config/bridge-config';
import type { ServiceSettings } from './service-command';

export const toBridgeConfig = ({
  replyStyle,
  discordApiUrl: _discordApiUrl,
  ...settings
}: ServiceSettings): BridgeConfig => ({
  ...settings,
  replyStyles: replyStyle === null ? {} : { discord: replyStyle },
});
