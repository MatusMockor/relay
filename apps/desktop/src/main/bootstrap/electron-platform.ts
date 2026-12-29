import { app } from 'electron';
import { resolveLocalPaths, type LocalPaths } from '../composition/local-paths';
import { ElectronPowerEvents } from '../platform/electron-power-events';
import { ElectronSecretCipher } from '../platform/electron-secret-cipher';
import { ElectronUrlOpener } from '../platform/electron-url-opener';
import {
  type MigrationsLocation,
  resolveDiscordMigrationsFolder,
  resolveMigrationsFolder,
} from './resolve-migrations-folder';

const migrationsLocation = (): MigrationsLocation => ({
  isPackaged: app.isPackaged,
  resourcesPath: process.resourcesPath,
  appPath: app.getAppPath(),
});

export const electronLocalPaths = (): LocalPaths =>
  resolveLocalPaths(app.getPath('userData'), resolveMigrationsFolder(migrationsLocation()));

export const electronDiscordMigrations = (): string =>
  resolveDiscordMigrationsFolder(migrationsLocation());

export const electronPlatform = () => ({
  cipher: new ElectronSecretCipher(process.platform),
  power: new ElectronPowerEvents(),
  opener: new ElectronUrlOpener(),
});
