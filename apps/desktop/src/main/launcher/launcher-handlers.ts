import { ForbiddenError } from '@relay/engine';
import type { DeviceSettingsStore } from '@relay/local-runtime';
import type { IpcInvokeHandlers } from '@relay/local-runtime/ipc';
import { isLauncherEnabled } from '@relay/shared/domain';
import type { LaunchDesk } from './launch-desk';
import type { LauncherCatalogReader } from './launcher-catalog';
import type { LauncherConnections } from './launcher-connections';
import type { LauncherModelDesk } from './launcher-models';
import type { LauncherProjectDesk } from './launcher-projects';

export const LAUNCHER_HIDDEN_MESSAGE = 'T3 Code je v Relay skrytý.';

export interface LauncherHandlerDeps {
  readonly deviceSettings: Pick<DeviceSettingsStore, 'get'>;
  readonly connections: LauncherConnections;
  readonly desk: LaunchDesk;
  readonly catalog: LauncherCatalogReader;
  readonly projects: Pick<LauncherProjectDesk, 'refresh' | 'add'>;
  readonly models: Pick<LauncherModelDesk, 'offered' | 'defaultModel' | 'setDefaultModel'>;
}

export const createLauncherHandlers = (deps: LauncherHandlerDeps): IpcInvokeHandlers => {
  const { catalog, connections, desk, deviceSettings, models, projects } = deps;
  const whenEnabled =
    <Input, Output>(handle: (input: Input) => Promise<Output> | Output) =>
    async (input: Input): Promise<Output> => {
      if (!isLauncherEnabled(await deviceSettings.get())) {
        throw new ForbiddenError(LAUNCHER_HIDDEN_MESSAGE);
      }
      return handle(input);
    };
  return {
    'local.launcher.connection': whenEnabled(() => connections.current()),
    'local.launcher.signIn': whenEnabled((input) => connections.signIn(input)),
    'local.launcher.signOut': whenEnabled(() => connections.signOut()),
    'local.launcher.open': whenEnabled((source) => desk.open(source)),
    'local.launcher.options': whenEnabled(({ draftId }) => desk.options(draftId)),
    'local.launcher.refreshMachines': whenEnabled(() => catalog.refreshMachines()),
    'local.launcher.catalog': whenEnabled((input) => catalog.read(input)),
    'local.launcher.refreshProjects': whenEnabled((input) => projects.refresh(input)),
    'local.launcher.addProject': whenEnabled((input) => projects.add(input)),
    'local.launcher.models': whenEnabled(() => models.offered()),
    'local.launcher.defaultModel': whenEnabled(() => models.defaultModel()),
    'local.launcher.setDefaultModel': whenEnabled((input) => models.setDefaultModel(input)),
    'local.launcher.reconcile': whenEnabled(({ draftId }) => desk.reconcile(draftId)),
    'local.launcher.launch': whenEnabled((input) => desk.launch(input)),
  };
};
