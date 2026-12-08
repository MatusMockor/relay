import type { SecretStore } from '@relay/local-runtime';
import { MemorySecretStore } from '@relay/local-runtime/testing';
import type { DocumentName } from '../../src/protocol/platform-call';
import {
  type AuthBrowser,
  refusingAuthBrowser,
  refusingTokenEndpoint,
  type TokenEndpoint,
} from '../../src/rn/google-platform';
import type { PlatformServices } from '../../src/rn/platform-host';

export class MemoryDocuments {
  readonly values = new Map<DocumentName, unknown>();

  read(name: DocumentName): Promise<unknown> {
    return Promise.resolve(this.values.get(name) ?? null);
  }

  write(name: DocumentName, value: unknown): Promise<void> {
    this.values.set(name, value);
    return Promise.resolve();
  }
}

export class RecordingUrls {
  readonly opened: string[] = [];

  open(url: string): Promise<void> {
    this.opened.push(url);
    return Promise.resolve();
  }
}

export interface TestPlatform extends PlatformServices {
  readonly documents: MemoryDocuments;
  readonly urls: RecordingUrls;
}

export interface TestGoogleServices {
  readonly authBrowser: AuthBrowser;
  readonly tokenEndpoint: TokenEndpoint;
}

const REFUSING_GOOGLE: TestGoogleServices = {
  authBrowser: refusingAuthBrowser,
  tokenEndpoint: refusingTokenEndpoint,
};

export const createTestPlatform = (
  secrets: SecretStore = new MemorySecretStore(),
  google: TestGoogleServices = REFUSING_GOOGLE,
): TestPlatform => ({
  secrets,
  documents: new MemoryDocuments(),
  urls: new RecordingUrls(),
  authBrowser: google.authBrowser,
  tokenEndpoint: google.tokenEndpoint,
});
