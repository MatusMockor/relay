import type { IncomingMessage } from 'node:http';
import { type Agent, get } from 'node:https';
import type { SourceAttachment, SourceKind } from '../contract';
import type { SourceFile, SourceFileFetcher } from '../ports';

const DEFAULT_TIMEOUT_MS = 15_000;

export interface HttpsFileFetcherOptions {
  allowedHosts: Partial<Record<SourceKind, readonly string[]>>;
  timeoutMs?: number;
  agent?: Agent;
}

export class HttpsFileFetcher implements SourceFileFetcher {
  constructor(private readonly options: HttpsFileFetcherOptions) {}

  async fetch(
    kind: SourceKind,
    attachment: SourceAttachment,
    maxBytes: number,
  ): Promise<SourceFile> {
    const response = await this.request(this.allowedUrl(kind, attachment.url));
    try {
      const bytes = await this.readBody(response, maxBytes);
      return { bytes, contentType: response.headers['content-type'] ?? null };
    } finally {
      response.destroy();
    }
  }

  private allowedUrl(kind: SourceKind, value: string): URL {
    const url = new URL(value);
    const hosts = this.options.allowedHosts[kind] ?? [];
    if (url.protocol !== 'https:' || !hosts.includes(url.host)) {
      throw new Error('The file is not on an allowed https host.');
    }
    return url;
  }

  private request(url: URL): Promise<IncomingMessage> {
    const { agent, timeoutMs = DEFAULT_TIMEOUT_MS } = this.options;
    return new Promise((resolve, reject) => {
      get(
        url,
        {
          signal: AbortSignal.timeout(timeoutMs),
          ...(agent === undefined ? {} : { agent }),
        },
        resolve,
      ).on('error', reject);
    });
  }

  private async readBody(response: IncomingMessage, maxBytes: number): Promise<Uint8Array> {
    if (response.statusCode !== 200) {
      throw new Error(`The file host answered HTTP ${response.statusCode ?? 0}.`);
    }
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of response as AsyncIterable<Buffer>) {
      size += chunk.length;
      if (size > maxBytes) {
        throw new Error('The file is larger than allowed.');
      }
      chunks.push(chunk);
    }
    return Buffer.concat(chunks);
  }
}
