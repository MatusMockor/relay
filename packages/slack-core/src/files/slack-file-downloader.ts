import { ForbiddenError, ProviderError, ValidationError } from '@relay/engine';
import { type SlackNetworkPolicy, parseUrl } from '../network-policy';
import { rateLimited, slackTransferFailed } from '../api/slack-api-errors';
import type { SlackFile } from '../api/slack-schemas';
import { isExternalFile } from './file-mapper';

export interface FileDownload {
  readonly file: SlackFile;
  readonly token: string;
  readonly maxBytes: number;
  readonly signal?: AbortSignal;
}

export const EXTERNAL_FILE_MESSAGE = 'Súbor je uložený mimo Slacku. Otvor ho v prehliadači.';
const FILE_UNAVAILABLE_MESSAGE = 'Súbor sa nepodarilo stiahnuť zo Slacku.';
const FILE_FORBIDDEN_MESSAGE = 'Slack súbor nevydal. Skontroluj oprávnenie files:read.';
const FILE_TOO_LARGE_MESSAGE = 'Súbor je príliš veľký na zobrazenie.';
const MAX_REDIRECTS = 3;
const RETRY_AFTER_MS = 30_000;
const DEFAULT_TIMEOUT_MS = 60_000;

const isRedirect = (status: number): boolean => [301, 302, 303, 307, 308].includes(status);

export class SlackFileDownloader {
  constructor(
    private readonly network: SlackNetworkPolicy,
    private readonly timeoutMs: number = DEFAULT_TIMEOUT_MS,
  ) {}

  async download({
    file,
    token,
    maxBytes,
    signal,
  }: FileDownload): Promise<Uint8Array<ArrayBuffer>> {
    if (isExternalFile(file)) {
      throw new ValidationError(EXTERNAL_FILE_MESSAGE);
    }
    const url = parseUrl(file.url_private_download ?? file.url_private ?? '');
    if (url === null || !this.network.isFileUrl(url)) {
      throw new ProviderError(FILE_UNAVAILABLE_MESSAGE);
    }
    const response = await this.follow(url, token, signal);
    await this.assertContent(response, file);
    return await this.read(response, maxBytes);
  }

  private async follow(start: URL, token: string, stop?: AbortSignal): Promise<Response> {
    const timeout = AbortSignal.timeout(this.timeoutMs);
    const signal = stop === undefined ? timeout : AbortSignal.any([timeout, stop]);
    let url = start;
    let authorized = true;
    for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
      const response = await fetch(url, {
        redirect: 'manual',
        signal,
        headers: authorized ? { authorization: `Bearer ${token}` } : {},
      }).catch(() => {
        throw slackTransferFailed();
      });
      if (!isRedirect(response.status)) {
        return response;
      }
      await response.body?.cancel();
      const next = parseUrl(response.headers.get('location') ?? '', url.href);
      if (next === null || !this.network.isRedirectUrl(next)) {
        throw new ProviderError(FILE_UNAVAILABLE_MESSAGE);
      }
      authorized = authorized && this.network.isFileUrl(next);
      url = next;
    }
    throw new ProviderError(FILE_UNAVAILABLE_MESSAGE);
  }

  private async assertContent(response: Response, file: SlackFile): Promise<void> {
    const type = response.headers.get('content-type') ?? '';
    const loginPage = type.startsWith('text/html') && file.mimetype !== 'text/html';
    if (response.ok && !loginPage) {
      return;
    }
    await response.body?.cancel();
    if (response.status === 429) {
      throw rateLimited(RETRY_AFTER_MS);
    }
    if (loginPage) {
      throw new ForbiddenError(FILE_FORBIDDEN_MESSAGE);
    }
    throw new ProviderError(FILE_UNAVAILABLE_MESSAGE);
  }

  private async read(response: Response, maxBytes: number): Promise<Uint8Array<ArrayBuffer>> {
    if (Number(response.headers.get('content-length') ?? 0) > maxBytes) {
      await response.body?.cancel();
      throw new ValidationError(FILE_TOO_LARGE_MESSAGE);
    }
    if (response.body === null) {
      return new Uint8Array();
    }
    const chunks: Uint8Array[] = [];
    const reader = response.body.getReader();
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read().catch(() => {
        throw slackTransferFailed();
      });
      if (done) {
        break;
      }
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel();
        throw new ValidationError(FILE_TOO_LARGE_MESSAGE);
      }
      chunks.push(value);
    }
    return new Uint8Array(Buffer.concat(chunks));
  }
}
