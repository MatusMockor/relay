export {
  readCurrentApplication,
  type CurrentApplication,
  type CurrentApplicationResult,
} from './application/current-application';
export {
  createDiscordBridge,
  type DiscordBridge,
  type DiscordBridgeOptions,
} from './discord-bridge';
export { checkDiscordLogin, type DiscordLogin } from './gateway/check-login';
export { GatewayFatalError, type GatewayFatalReason } from './gateway/gateway-failure';
export {
  identifyBlockedUntil,
  toIdentifyReport,
  type IdentifyWindow,
  type IdentifyWindowRepository,
} from './gateway/identify-window';
export {
  type KeptLaunchDetails,
  LAUNCH_HISTORY_MS,
  type LaunchDetails,
  type LaunchDetailsRepository,
} from './launch/launch-details';
export type { DiscordLog, DiscordLogEvent, FailureSummary } from './log';
export {
  registerDiscordCommands,
  type DiscordCredentials,
  type RegisteredCommand,
} from './rest/register-commands';
export { DISCORD_ATTACHMENT_HOSTS, isDiscordAttachmentUrl } from './source/attachment-hosts';
export type { FolderBrowser, FolderListing } from './projects/folder-browser';
