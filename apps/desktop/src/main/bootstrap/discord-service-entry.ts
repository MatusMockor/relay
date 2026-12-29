import { fileURLToPath } from 'node:url';
import { app } from 'electron';
import type { DiscordServiceInput } from '../composition/discord-launch';
import { electronDiscordMigrations } from './electron-platform';
import { developmentDiscordApi } from './development-discord-api';

export const electronDiscordService = (): DiscordServiceInput => ({
  commandLine: {
    command: process.execPath,
    args: [fileURLToPath(new URL('./discord-bridge-service.js', import.meta.url))],
    env: { ELECTRON_RUN_AS_NODE: '1' },
  },
  migrationsFolder: electronDiscordMigrations(),
  apiUrl: developmentDiscordApi(app.isPackaged, process.env),
});
