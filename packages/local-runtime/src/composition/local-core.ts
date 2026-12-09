import type { EngineServices, Repositories } from '@relay/engine';
import { fetchTokenTransport } from '@relay/mail-core';
import type { RealtimeEvent } from '@relay/shared/realtime';
import { AiLocationGate } from '../ai/ai-location-gate';
import type { HistoryProgressSource } from '../background/history/history-progress-source';
import type { LocalBackground } from '../background/local-background';
import { EventHub } from '../events/event-hub';
import { HubEventPublisher } from '../events/hub-event-publisher';
import { GoogleOAuthCoordinator } from '../oauth/google-oauth-coordinator';
import { SingleFlightOAuth } from '../oauth/single-flight-oauth';
import { NamespacedSecretStore } from '../secrets/namespaced-secret-store';
import { SecretStoreCredentialVault } from '../secrets/secret-store-credential-vault';
import type { SyncTrigger } from '../sync/sync-trigger';
import { EngineGoogleAccountConnector } from './google-account-connector';
import { createLocalCoreBackground } from './local-core-background';
import type { LocalCoreInput } from './local-core-input';
import { createLocalEngineServices } from './local-engine-services';
import { createLocalSyncTrigger } from './local-sync-trigger';
import type { MailAdapters } from './mail-adapters';

const CREDENTIALS_SECRET_NAMESPACE = 'credentials';

export interface LocalCore {
  readonly services: EngineServices;
  readonly repositories: Repositories;
  readonly mail: MailAdapters;
  readonly hub: EventHub<RealtimeEvent>;
  readonly vault: SecretStoreCredentialVault;
  readonly background: LocalBackground;
  readonly sync: SyncTrigger;
  readonly history: HistoryProgressSource;
  readonly oauth: GoogleOAuthCoordinator;
  readonly aiGate: AiLocationGate;
  start(): Promise<void>;
  close(): Promise<void>;
}

export const createLocalCore = (input: LocalCoreInput): LocalCore => {
  const { userId } = input;
  const hub = new EventHub<RealtimeEvent>();
  const vault = new SecretStoreCredentialVault(
    new NamespacedSecretStore(input.secrets, CREDENTIALS_SECRET_NAMESPACE),
  );
  const tokenTransport = input.tokenTransport ?? fetchTokenTransport();
  const engine = createLocalEngineServices(input, {
    vault,
    publisher: new HubEventPublisher(hub),
    tokenTransport,
  });
  const { services } = engine;
  const aiGate = new AiLocationGate(() => services.ai.locationFor(userId));
  const { background, history } = createLocalCoreBackground(input, { services, hub, aiGate });
  const oauth = new GoogleOAuthCoordinator(
    input.googleAuthorizer,
    new EngineGoogleAccountConnector(services, userId, {
      verifyConnection: input.verifyGoogleAccounts ?? true,
      requireVerifiedIdentity: input.requireVerifiedGoogleIdentity ?? false,
      transport: tokenTransport,
      clock: input.clock,
    }),
    { reconnect: input.googleReconnect ?? false },
    input.oauthFlights ?? new SingleFlightOAuth(),
  );
  return {
    ...engine,
    hub,
    vault,
    background,
    sync: createLocalSyncTrigger(services, userId),
    history,
    oauth,
    aiGate,
    start: async () => {
      await services.ai.relocateQueued(userId);
    },
    close: async () => {
      await oauth.shutdown();
      await background.shutdown();
      await services.readSessions.closeAll();
    },
  };
};
