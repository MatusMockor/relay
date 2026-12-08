import { MemorySecretStore } from '@relay/local-runtime/testing';
import {
  type DocumentName,
  type PlatformServices,
  refusingAuthBrowser,
  refusingTokenEndpoint,
} from '@relay/mobile-core';
import { type DevRoutes, type DevTrust, NO_DEV_ROUTES } from '@relay/react-native-node/sockets';
import { nodeRawSocketFactory } from '@relay/react-native-node/testing';
import type { MobilePlatform } from '../../src/core/mobile-platform';
import type { GooglePlatformServices } from '../../src/platform/google-platform-services';

class MemoryDocuments {
  private readonly values = new Map<DocumentName, unknown>();

  read(name: DocumentName): Promise<unknown> {
    return Promise.resolve(this.values.get(name) ?? null);
  }

  write(name: DocumentName, value: unknown): Promise<void> {
    this.values.set(name, value);
    return Promise.resolve();
  }
}

const REFUSING_GOOGLE: GooglePlatformServices = {
  authBrowser: refusingAuthBrowser,
  tokenEndpoint: refusingTokenEndpoint,
};

export const memoryPlatform = (
  trust: DevTrust,
  logs: string[] = [],
  secrets: PlatformServices['secrets'] = new MemorySecretStore(),
  google: GooglePlatformServices = REFUSING_GOOGLE,
  routes: DevRoutes = NO_DEV_ROUTES,
): MobilePlatform => ({
  services: {
    secrets,
    documents: new MemoryDocuments(),
    urls: { open: () => Promise.resolve() },
    ...google,
  },
  sockets: nodeRawSocketFactory,
  trust,
  routes,
  log: (level, line) => logs.push(`${level}: ${line}`),
});
