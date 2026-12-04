import { MemorySecretStore } from '@relay/local-runtime/testing';
import type { DocumentName, PlatformServices } from '@relay/mobile-core';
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

const memoryServices = (): PlatformServices => ({
  secrets: new MemorySecretStore(),
  documents: new MemoryDocuments(),
  urls: { open: () => Promise.resolve() },
});

export const memoryPlatform = (trust: DevTrust, logs: string[] = []): MobilePlatform => ({
  services: memoryServices(),
  sockets: nodeRawSocketFactory,
  trust,
  log: (level, line) => logs.push(`${level}: ${line}`),
});
