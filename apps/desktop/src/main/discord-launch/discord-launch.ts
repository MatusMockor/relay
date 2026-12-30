import { ConflictError, type Logger } from '@relay/engine';
import { EventHub } from '@relay/local-runtime';
import type {
  DiscordLaunchRegistration,
  DiscordLaunchSaveInput,
  DiscordLaunchSaveResult,
  DiscordLaunchSignInInput,
  DiscordLaunchState,
  LauncherSignInResult,
  LauncherSignOutResult,
} from '@relay/shared/domain';
import type { LauncherConnections } from '../launcher/launcher-connections';
import type { LaunchOverview } from './launch-overview';
import type { ServiceSupervisor } from './process/service-supervisor';
import type { ServiceControl } from './service/service-control';
import type { ApplicationDesk } from './setup/application-desk';
import type { CommandRegistration } from './setup/command-registration';
import type { DataFolders } from './setup/data-folders';
import type { IdentityGate } from './setup/identity-gate';
import type { LaunchPreferencesStore } from './setup/launch-preferences';

export interface DiscordLaunchChanged {
  readonly type: 'changed';
}

export interface DiscordLaunchDeps {
  readonly overview: LaunchOverview;
  readonly applications: ApplicationDesk;
  readonly connections: LauncherConnections;
  readonly preferences: LaunchPreferencesStore;
  readonly registration: CommandRegistration;
  readonly control: ServiceControl;
  readonly supervisor: Pick<ServiceSupervisor, 'changes'>;
  readonly folders: Pick<DataFolders, 'recover'>;
  readonly gate: Pick<IdentityGate, 'bindSession'>;
  readonly logger: Logger;
}

export class DiscordLaunch {
  readonly changes = new EventHub<DiscordLaunchChanged>();
  private stopListening: (() => void) | null = null;

  constructor(private readonly deps: DiscordLaunchDeps) {}

  start(): void {
    this.stopListening = this.deps.supervisor.changes.subscribe(() => {
      this.changed();
    });
    void this.deps.folders.recover().catch((error: unknown) => {
      this.deps.logger.warn('An interrupted takeover was not cleaned up', { error });
    });
    void this.deps.control.start();
  }

  async close(): Promise<void> {
    await this.deps.control.close();
    this.stopListening?.();
  }

  isSetUp(): Promise<boolean> {
    return this.deps.overview.isSetUp();
  }

  state(): Promise<DiscordLaunchState> {
    return this.deps.overview.read();
  }

  async save(input: DiscordLaunchSaveInput): Promise<DiscordLaunchSaveResult> {
    const outcome = await this.deps.applications.save(input);
    if (outcome.status === 'confirmation-required') {
      return outcome;
    }
    this.follow();
    return { status: 'saved', state: await this.state() };
  }

  async registerCommands(): Promise<DiscordLaunchRegistration> {
    const result = await this.deps.registration.register();
    this.changed();
    return result;
  }

  async signIn(input: DiscordLaunchSignInInput): Promise<LauncherSignInResult> {
    const { connections, gate } = this.deps;
    const result = await connections.signIn({ ...input, allowEdits: false }, gate.bindSession());
    this.follow();
    return result;
  }

  cancelSignIn(): void {
    this.deps.connections.cancelSignIn();
  }

  async signOut(): Promise<LauncherSignOutResult> {
    const result = await this.deps.connections.signOut();
    this.follow();
    return result;
  }

  async setEnabled(enabled: boolean): Promise<DiscordLaunchState> {
    const { application } = await this.state();
    if (enabled && application === null) {
      throw new ConflictError('Najprv over token bota a ulož aplikáciu.');
    }
    await this.deps.preferences.update({ enabled });
    this.follow();
    return this.state();
  }

  restart(): Promise<DiscordLaunchState> {
    void this.deps.control.restart();
    return this.state();
  }

  private follow(): void {
    void this.deps.control.apply();
    this.changed();
  }

  private changed(): void {
    this.changes.publish({ type: 'changed' });
  }
}
