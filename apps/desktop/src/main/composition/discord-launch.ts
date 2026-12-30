import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import {
  DEFAULT_T3_MCP_URL,
  DiscordApplicationInspector,
  TerminalSetup,
} from '@relay/discord-bridge';
import type { Clock, Logger } from '@relay/engine';
import type { DeviceSettingsStore, SecretStore, Timers } from '@relay/local-runtime';
import type { DiscordCheckHandlerDeps } from '../discord-launch/checks/discord-check-handlers';
import { DiscordChecks } from '../discord-launch/checks/discord-checks';
import { DiscordLaunch } from '../discord-launch/discord-launch';
import type { DiscordLaunchHandlerDeps } from '../discord-launch/discord-launch-handlers';
import { discordHidden, discordLaunchHidden } from '../discord-launch/discord-visibility';
import { LaunchOverview } from '../discord-launch/launch-overview';
import type {
  ProcessEnvironment,
  ServiceCommandLine,
} from '../discord-launch/process/service-command-line';
import { NodeServiceSpawner } from '../discord-launch/process/service-process';
import { ServiceSupervisor } from '../discord-launch/process/service-supervisor';
import { ServiceDefaultModels } from '../discord-launch/service-default-models';
import { ServiceDoctor } from '../discord-launch/service-doctor';
import { ServiceControl } from '../discord-launch/service/service-control';
import { ServicePlanner } from '../discord-launch/service/service-plan';
import { ApplicationDesk } from '../discord-launch/setup/application-desk';
import { CommandRegistration } from '../discord-launch/setup/command-registration';
import { DataFolders } from '../discord-launch/setup/data-folders';
import { DiscordSettingsStore } from '../discord-launch/setup/discord-settings-store';
import { IdentityGate } from '../discord-launch/setup/identity-gate';
import { IdentityReplacement } from '../discord-launch/setup/identity-replacement';
import {
  LaunchPreferencesSchema,
  LaunchPreferencesStore,
} from '../discord-launch/setup/launch-preferences';
import { TerminalTakeover } from '../discord-launch/setup/terminal-takeover';
import { DISCORD_CLIENT_NAME, T3DirectorySource } from '../discord-launch/t3-directory-source';
import { LauncherConnections } from '../launcher/launcher-connections';
import { LauncherModelDesk } from '../launcher/launcher-models';
import { SignInAttempts } from '../launcher/sign-in-attempts';
import { T3ConnectionStore } from '../launcher/t3/t3-connection-store';
import { JsonFile } from '../storage/json-file';
import { VisibilityGuard } from '../visibility/visibility-guard';

export interface DiscordServiceInput {
  readonly commandLine: ServiceCommandLine;
  readonly migrationsFolder: string;
  readonly apiUrl: string | null;
}

export interface DiscordLaunchInput {
  readonly userData: string;
  readonly secrets: SecretStore;
  readonly deviceSettings: DeviceSettingsStore;
  readonly service: DiscordServiceInput;
  readonly env: ProcessEnvironment;
  readonly timers: Timers;
  readonly clock: Clock;
  readonly logger: Logger;
}

export interface DiscordLaunchModule {
  readonly handlers: DiscordLaunchHandlerDeps & DiscordCheckHandlerDeps;
  start(): void;
  close(): Promise<void>;
}

const DATA_FOLDER = 'discord-launch';

export const createDiscordLaunch = (input: DiscordLaunchInput): DiscordLaunchModule => {
  const { clock, deviceSettings, env, secrets, timers } = input;
  const { apiUrl: discordApiUrl, commandLine, migrationsFolder } = input.service;
  const logger = input.logger.child({ component: 'discord-launch' });
  const settings = new DiscordSettingsStore(secrets);
  const baseDir = join(input.userData, DATA_FOLDER);
  const folders = new DataFolders(baseDir, settings);
  const t3 = new T3ConnectionStore(secrets);
  const visibility = new VisibilityGuard(deviceSettings, discordLaunchHidden);
  const connections = new LauncherConnections({
    store: t3,
    attempts: new SignInAttempts(visibility),
    clock,
    logger,
    clientName: DISCORD_CLIENT_NAME,
  });
  const preferences = new LaunchPreferencesStore(
    new JsonFile(join(input.userData, 'discord-launch.json'), LaunchPreferencesSchema),
  );
  const terminal = new TerminalSetup(env);
  const takeover = new TerminalTakeover({
    terminal,
    settings,
    folders,
    baseDir,
    migrationsFolder,
  });
  const planner = new ServicePlanner({
    deviceSettings,
    preferences,
    settings,
    connections: t3,
    terminal,
    defaultServerUrl: DEFAULT_T3_MCP_URL,
    folders,
    migrationsFolder,
    discordApiUrl,
  });
  const supervisor = new ServiceSupervisor({
    spawner: new NodeServiceSpawner({ commandLine, env, timers }),
    timers,
    clock,
    logger,
  });
  const control = new ServiceControl({ planner, supervisor, deviceSettings, logger });
  const gate = new IdentityGate();
  const applications = new ApplicationDesk({
    inspector: new DiscordApplicationInspector(discordApiUrl ?? undefined),
    settings,
    takeover,
    folders,
    replacement: new IdentityReplacement({ gate, preferences, control, connections }),
    newId: randomUUID,
  });
  const launch = new DiscordLaunch({
    overview: new LaunchOverview({
      settings,
      preferences,
      connections,
      supervisor,
      takeover,
      defaultServerUrl: DEFAULT_T3_MCP_URL,
    }),
    applications,
    connections,
    preferences,
    registration: new CommandRegistration({ settings, preferences, discordApiUrl, logger }),
    control,
    supervisor,
    folders,
    gate,
    logger,
  });
  return {
    handlers: {
      visibility,
      checksVisibility: new VisibilityGuard(deviceSettings, discordHidden),
      launch,
      checks: new DiscordChecks({ settings, folders, clock }),
      applications,
      doctor: new ServiceDoctor(planner, t3, clock),
      models: new LauncherModelDesk({
        runtimes: new T3DirectorySource(t3, clock),
        defaultModels: new ServiceDefaultModels({ settings, folders, migrationsFolder }),
      }),
    },
    start: () => {
      launch.start();
    },
    close: () => launch.close(),
  };
};
