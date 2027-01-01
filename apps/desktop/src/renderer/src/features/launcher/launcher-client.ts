import { unwrap } from '@relay/client/local';
import type {
  LauncherAddedProject,
  LauncherCatalog,
  LauncherCatalogInput,
  LauncherConnection,
  LauncherContinueInput,
  LauncherDraft,
  LauncherEarlier,
  LauncherLaunchInput,
  LauncherLaunchResult,
  LauncherMachines,
  LauncherModelReference,
  LauncherModels,
  LauncherNewProject,
  LauncherOptions,
  LauncherProjects,
  LauncherSignInInput,
  LauncherSignInResult,
  LauncherSignOutResult,
  LauncherSource,
  OkResponse,
  RelayBridge,
} from '@relay/shared';

export interface LauncherClient {
  connection(): Promise<LauncherConnection>;
  signIn(input: LauncherSignInInput): Promise<LauncherSignInResult>;
  cancelSignIn(): Promise<OkResponse>;
  signOut(): Promise<LauncherSignOutResult>;
  open(source: LauncherSource): Promise<LauncherDraft>;
  options(draftId: string): Promise<LauncherOptions>;
  ownOptions(): Promise<LauncherOptions>;
  refreshMachines(): Promise<LauncherMachines>;
  catalog(input: LauncherCatalogInput): Promise<LauncherCatalog>;
  refreshProjects(environmentId: string): Promise<LauncherProjects>;
  addProject(project: LauncherNewProject): Promise<LauncherAddedProject>;
  models(): Promise<LauncherModels>;
  defaultModel(): Promise<LauncherModelReference | null>;
  setDefaultModel(model: LauncherModelReference): Promise<LauncherModelReference>;
  reconcile(draftId: string): Promise<LauncherEarlier>;
  continueLaunch(input: LauncherContinueInput): Promise<LauncherLaunchResult>;
  launch(input: LauncherLaunchInput): Promise<LauncherLaunchResult>;
}

export type LauncherAccountClient = Pick<
  LauncherClient,
  | 'connection'
  | 'signIn'
  | 'cancelSignIn'
  | 'signOut'
  | 'models'
  | 'defaultModel'
  | 'setDefaultModel'
>;

export const createLauncherClient = (bridge: RelayBridge): LauncherClient => ({
  connection: () => unwrap(bridge.invoke('local.launcher.connection')),
  signIn: (input) => unwrap(bridge.invoke('local.launcher.signIn', input)),
  cancelSignIn: () => unwrap(bridge.invoke('local.launcher.cancelSignIn')),
  signOut: () => unwrap(bridge.invoke('local.launcher.signOut')),
  open: (source) => unwrap(bridge.invoke('local.launcher.open', source)),
  options: (draftId) => unwrap(bridge.invoke('local.launcher.options', { draftId })),
  ownOptions: () => unwrap(bridge.invoke('local.launcher.ownOptions')),
  refreshMachines: () => unwrap(bridge.invoke('local.launcher.refreshMachines')),
  catalog: (input) => unwrap(bridge.invoke('local.launcher.catalog', input)),
  refreshProjects: (environmentId) =>
    unwrap(bridge.invoke('local.launcher.refreshProjects', { environmentId })),
  addProject: (project) => unwrap(bridge.invoke('local.launcher.addProject', project)),
  models: () => unwrap(bridge.invoke('local.launcher.models')),
  defaultModel: () => unwrap(bridge.invoke('local.launcher.defaultModel')),
  setDefaultModel: (model) => unwrap(bridge.invoke('local.launcher.setDefaultModel', model)),
  reconcile: (draftId) => unwrap(bridge.invoke('local.launcher.reconcile', { draftId })),
  continueLaunch: (input) => unwrap(bridge.invoke('local.launcher.continueLaunch', input)),
  launch: (input) => unwrap(bridge.invoke('local.launcher.launch', input)),
});
