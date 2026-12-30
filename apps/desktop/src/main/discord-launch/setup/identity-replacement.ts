import type { LauncherConnections } from '../../launcher/launcher-connections';
import type { ServiceControl } from '../service/service-control';
import type { IdentityGate } from './identity-gate';
import type { LaunchPreferencesStore } from './launch-preferences';

export interface IdentityReplacementDeps {
  readonly gate: Pick<IdentityGate, 'replace'>;
  readonly preferences: Pick<LaunchPreferencesStore, 'update'>;
  readonly control: Pick<ServiceControl, 'apply'>;
  readonly connections: Pick<LauncherConnections, 'signOut'>;
}

export class IdentityReplacement {
  constructor(private readonly deps: IdentityReplacementDeps) {}

  run(save: () => Promise<void>): Promise<void> {
    const { connections, control, gate, preferences } = this.deps;
    return gate.replace(async () => {
      await preferences.update({ enabled: false });
      void control.apply();
      await connections.signOut();
      await save();
    });
  }
}
