import type { AiMailToolsEndpoint, AiRunnerRegistry } from '@relay/engine';
import type {
  GoogleAuthorizer,
  GoogleClientConfigSource,
  LocalCoreInput,
  LocalStore,
  SingleFlightOAuth,
} from '@relay/local-runtime';
import { LOCAL_USER_ID } from '@relay/store-sqlite';
import { FileAttachmentBlobCatalog } from '../storage/file-attachment-blob-catalog';
import { FileAttachmentStore } from '../storage/file-attachment-store';
import { createDesktopEngineExtensions } from './desktop-engine-extensions';
import type { LocalRuntimeInput } from './local-runtime-input';
import type { PlatformInfrastructure } from './main-infrastructure';

export interface DesktopCoreInputDeps {
  readonly runtime: LocalRuntimeInput;
  readonly platform: PlatformInfrastructure;
  readonly store: LocalStore;
  readonly googleClient: GoogleClientConfigSource;
  readonly googleAuthorizer: GoogleAuthorizer;
  readonly oauthFlights: SingleFlightOAuth;
  readonly aiRunners: AiRunnerRegistry;
  readonly mailTools: AiMailToolsEndpoint | null;
}

export const createDesktopCoreInput = (deps: DesktopCoreInputDeps): LocalCoreInput => {
  const { runtime, platform } = deps;
  const attachmentsDirectory = platform.paths.attachments;
  return {
    userId: LOCAL_USER_ID,
    store: deps.store,
    secrets: platform.secrets,
    deviceSettings: platform.deviceSettings,
    attachments: (references) => ({
      store: new FileAttachmentStore(attachmentsDirectory, platform.ids),
      blobs: new FileAttachmentBlobCatalog(attachmentsDirectory, references),
    }),
    ids: platform.ids,
    clock: runtime.clock,
    logger: runtime.logger,
    timers: runtime.timers,
    power: runtime.power,
    googleClient: deps.googleClient,
    googleAuthorizer: deps.googleAuthorizer,
    oauthFlights: deps.oauthFlights,
    googleReconnect: false,
    allowPlaintextMail: runtime.allowPlaintextMail ?? false,
    verifyGoogleAccounts: runtime.verifyGoogleAccounts ?? true,
    ...(runtime.historyCadence === undefined ? {} : { historyCadence: runtime.historyCadence }),
    ...(runtime.historyOptions === undefined ? {} : { historyOptions: runtime.historyOptions }),
    extensions: createDesktopEngineExtensions({
      platform,
      env: runtime.env,
      clock: runtime.clock,
      googleClient: deps.googleClient,
      aiRunners: deps.aiRunners,
      ...(runtime.taskSystems === undefined ? {} : { taskSystems: runtime.taskSystems }),
      mailTools: deps.mailTools,
    }),
  };
};
