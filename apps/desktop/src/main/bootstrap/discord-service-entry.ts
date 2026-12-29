import { fileURLToPath } from 'node:url';
import type { ServiceCommandLine } from '../discord-launch/process/service-command-line';

export const electronDiscordService = (): ServiceCommandLine => ({
  command: process.execPath,
  args: [fileURLToPath(new URL('./discord-bridge-service.js', import.meta.url))],
  env: { ELECTRON_RUN_AS_NODE: '1' },
});
