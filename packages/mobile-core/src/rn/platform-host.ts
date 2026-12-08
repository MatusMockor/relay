import { ValidationError } from '@relay/engine';
import type { SecretStore, UrlOpener } from '@relay/local-runtime';
import { toApiError } from '@relay/local-runtime/ipc';
import type { ApiErrorBody } from '@relay/shared/api';
import type { z } from 'zod';
import { safePost } from '../channel/safe-post';
import {
  AuthBrowseResultSchema,
  type DocumentName,
  type PlatformCall,
  type PlatformResult,
} from '../protocol/platform-call';
import { TokenHttpResponseSchema } from '../protocol/token-grant';
import type { ToCore } from '../protocol/to-core';
import type { AuthBrowser, TokenEndpoint } from './google-platform';

export interface PlatformDocuments {
  read(name: DocumentName): Promise<unknown>;
  write(name: DocumentName, value: unknown): Promise<void>;
}

export interface PlatformServices {
  readonly secrets: SecretStore;
  readonly documents: PlatformDocuments;
  readonly urls: UrlOpener;
  readonly authBrowser: AuthBrowser;
  readonly tokenEndpoint: TokenEndpoint;
}

const UNDELIVERABLE: ApiErrorBody = {
  code: 'internal',
  message: 'Platform result could not be sent to the core',
};

const checked = async (schema: z.ZodType, work: Promise<unknown>, call: string) => {
  const parsed = schema.safeParse(await work);
  if (!parsed.success) {
    throw new ValidationError(`Unexpected app result for ${call}`);
  }
  return parsed.data;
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
    case 'oauth.browse':
      return checked(
        AuthBrowseResultSchema,
        services.authBrowser.browse(call.flightId, call.url, call.redirectUri, call.ephemeral),
        call.type,
      );
    case 'oauth.dismiss':
      return services.authBrowser.dismiss(call.flightId);
    case 'oauth.token':
      return checked(TokenHttpResponseSchema, services.tokenEndpoint.post(call.grant), call.type);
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
    if (safePost(this.post, { type: 'platform.result', id, result })) {
      return;
    }
    safePost(this.post, {
      type: 'platform.result',
      id,
      result: { ok: false, error: UNDELIVERABLE },
    });
  }
}
