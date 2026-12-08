import { MemorySecretStore } from '@relay/local-runtime/testing';
import {
  type DocumentName,
  type PlatformServices,
  refusingAuthBrowser,
  refusingTokenEndpoint,
} from '@relay/mobile-core';
import type { DevTrust } from '@relay/react-native-node/sockets';
import { nodeRawSocketFactory } from '@relay/react-native-node/testing';
import type { MobilePlatform } from '../../src/core/mobile-platform';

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

const memoryServices = (secrets: PlatformServices['secrets']): PlatformServices => ({
  secrets,
  documents: new MemoryDocuments(),
  urls: { open: () => Promise.resolve() },
  authBrowser: refusingAuthBrowser,
  tokenEndpoint: refusingTokenEndpoint,
});

export const memoryPlatform = (
  trust: DevTrust,
  logs: string[] = [],
  secrets: PlatformServices['secrets'] = new MemorySecretStore(),
): MobilePlatform => ({
  services: memoryServices(secrets),
  sockets: nodeRawSocketFactory,
  trust,
  log: (level, line) => logs.push(`${level}: ${line}`),
});
