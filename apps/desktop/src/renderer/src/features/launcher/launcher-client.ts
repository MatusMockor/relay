import { unwrap } from '@relay/client/local';
import type {
  LauncherCatalog,
  LauncherConnection,
  LauncherDraft,
  LauncherEarlier,
  LauncherLaunchInput,
  LauncherLaunchResult,
  LauncherMachines,
  LauncherOptions,
  LauncherSignInInput,
  LauncherSignInResult,
  LauncherSignOutResult,
  LauncherSource,
  RelayBridge,
} from '@relay/shared';

export interface LauncherClient {
  connection(): Promise<LauncherConnection>;
  signIn(input: LauncherSignInInput): Promise<LauncherSignInResult>;
  signOut(): Promise<LauncherSignOutResult>;
  open(source: LauncherSource): Promise<LauncherDraft>;
  options(draftId: string): Promise<LauncherOptions>;
  refreshMachines(): Promise<LauncherMachines>;
  catalog(environmentId: string): Promise<LauncherCatalog>;
  reconcile(draftId: string): Promise<LauncherEarlier>;
  launch(input: LauncherLaunchInput): Promise<LauncherLaunchResult>;
}

export const createLauncherClient = (bridge: RelayBridge): LauncherClient => ({
  connection: () => unwrap(bridge.invoke('local.launcher.connection')),
  signIn: (input) => unwrap(bridge.invoke('local.launcher.signIn', input)),
  signOut: () => unwrap(bridge.invoke('local.launcher.signOut')),
  open: (source) => unwrap(bridge.invoke('local.launcher.open', source)),
  options: (draftId) => unwrap(bridge.invoke('local.launcher.options', { draftId })),
  refreshMachines: () => unwrap(bridge.invoke('local.launcher.refreshMachines')),
  catalog: (environmentId) => unwrap(bridge.invoke('local.launcher.catalog', { environmentId })),
  reconcile: (draftId) => unwrap(bridge.invoke('local.launcher.reconcile', { draftId })),
  launch: (input) => unwrap(bridge.invoke('local.launcher.launch', input)),
});
