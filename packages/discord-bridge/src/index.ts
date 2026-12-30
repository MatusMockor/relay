export { createDoctorChecks, type DoctorChecksOptions } from './composition/create-doctor-checks';
export { type RunBridgeOptions, runBridge } from './composition/run-bridge';
export { loadBotToken, parseBotToken, requireBotToken } from './config/bot-token';
export { type BridgeConfig, loadBridgeConfig } from './config/bridge-config';
export {
  BRIDGE_ENV_NAMES,
  DEFAULT_T3_MCP_URL,
  parseBridgeEnv,
  SnowflakeSchema,
} from './config/bridge-env';
export { ConfigurationError } from './config/configuration-error';
export { type Environment, loadEnvironment } from './config/env-file';
export { LAUNCH_HISTORY_MS, registerDiscordCommands } from './discord';
export { summarizeFailure } from './discord/log';
export type { DoctorAdvice } from './doctor/doctor-advice';
export type { CheckResult, DoctorCheck } from './doctor/doctor-check';
export { runCheck } from './doctor/run-check';
export {
  acquireInstanceLock,
  AlreadyRunningError,
  type InstanceLock,
} from './instance/instance-lock';
export {
  type BridgeDatabase,
  createIdentifyWindows,
  copyBridgeDatabase,
  type DatabaseCopy,
  FileIdentifyWindowRepository,
  type LaunchHistoryEntry,
  type LaunchHistoryQuery,
  openBridgeDatabase,
  readLaunchHistory,
  SqliteDefaultModelRepository,
  SqliteIdentifyWindowRepository,
  SqliteLaunchDetailsRepository,
  SqliteLaunchPreferenceRepository,
  SqliteLaunchRecordRepository,
  SqliteMessageArchiveRepository,
} from './persistence';
export {
  CLOSE_GRACE_MS,
  HANDSHAKE_GRACE_MS,
  LAUNCH_TIMEOUT_MS,
  STOP_GRACE_MS,
} from './runtime/stop-grace';
export type { StopCause } from './runtime/stop-request';
export { systemClock } from './runtime/system-clock';
export { isInside, isSameFile } from './secrets/file-access';
export { FileT3SessionStore, T3SessionSchema } from './secrets/file-t3-session-store';
export { readPrivateFile, writePrivateFile } from './secrets/private-file';
export { PartialWriteError } from './secrets/private-file-set';
export * from './setup';
export * from './service';
