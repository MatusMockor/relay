import type { SecretStore, UrlOpener } from '@relay/local-runtime';
import { toApiError } from '@relay/local-runtime/ipc';
import type { ApiErrorBody } from '@relay/shared/api';
import type { DocumentName, PlatformCall, PlatformResult } from '../protocol/platform-call';
import type { ToCore } from '../protocol/to-core';

export interface PlatformDocuments {
  read(name: DocumentName): Promise<unknown>;
  write(name: DocumentName, value: unknown): Promise<void>;
}

export interface PlatformServices {
  readonly secrets: SecretStore;
  readonly documents: PlatformDocuments;
  readonly urls: UrlOpener;
}

const UNDELIVERABLE: ApiErrorBody = {
  code: 'internal',
  message: 'Platform result could not be sent to the core',
};

const perform = (services: PlatformServices, call: PlatformCall): Promise<unknown> => {
  switch (call.type) {
    case 'secrets.get':
      return services.secrets.get(call.key);
    case 'secrets.set':
      return services.secrets.set(call.key, call.value);
    case 'secrets.delete':
      return services.secrets.delete(call.key);
    case 'secrets.replace':
      return services.secrets.replace(call.key, call.expected, call.next);
    case 'document.read':
      return services.documents.read(call.name);
    case 'document.write':
      return services.documents.write(call.name, call.value);
    case 'url.open':
      return services.urls.open(call.url);
  }
};

export class PlatformHost {
  constructor(
    private readonly services: PlatformServices,
    private readonly post: (message: ToCore) => void,
  ) {}

  answer(id: number, call: PlatformCall): void {
    void Promise.resolve()
      .then(() => perform(this.services, call))
      .then(
        (value): PlatformResult => ({ ok: true, value }),
        (error: unknown): PlatformResult => ({ ok: false, error: toApiError(error) }),
      )
      .then((result) => {
        this.reply(id, result);
      });
  }

  refuse(id: number, error: ApiErrorBody): void {
    this.reply(id, { ok: false, error });
  }

  private reply(id: number, result: PlatformResult): void {
    if (this.send({ type: 'platform.result', id, result })) {
      return;
    }
    this.send({ type: 'platform.result', id, result: { ok: false, error: UNDELIVERABLE } });
  }

  private send(message: ToCore): boolean {
    try {
      this.post(message);
      return true;
    } catch {
      return false;
    }
  }
}
