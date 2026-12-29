import type { LauncherConnections } from '../../launcher/launcher-connections';
import type { ServiceControl } from '../service/service-control';
import type { LaunchPreferencesStore } from './launch-preferences';

export interface IdentityRetirementDeps {
  readonly preferences: Pick<LaunchPreferencesStore, 'update'>;
  readonly control: Pick<ServiceControl, 'apply'>;
  readonly connections: Pick<LauncherConnections, 'signOut'>;
}

export class IdentityRetirement {
  constructor(private readonly deps: IdentityRetirementDeps) {}

  async retire(): Promise<void> {
    const { connections, control, preferences } = this.deps;
    await preferences.update({ enabled: false });
    void control.apply();
    await connections.signOut();
  }
}
