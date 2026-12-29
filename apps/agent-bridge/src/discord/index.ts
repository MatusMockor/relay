export {
  createDiscordBridge,
  type DiscordBridge,
  type DiscordBridgeOptions,
} from './discord-bridge';
export { checkDiscordLogin, type DiscordLoginStatus } from './gateway/check-login';
export { GatewayFatalError, type GatewayFatalReason } from './gateway/gateway-failure';
export type { DiscordLog, DiscordLogEvent, FailureSummary } from './log';
export {
  registerDiscordCommands,
  type DiscordCredentials,
  type RegisteredCommand,
} from './rest/register-commands';
export { DISCORD_ATTACHMENT_HOSTS, isDiscordAttachmentUrl } from './source/attachment-hosts';
