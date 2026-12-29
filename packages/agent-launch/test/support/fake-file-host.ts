import { execFile } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { Agent, createServer, type Server } from 'node:https';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';

const run = promisify(execFile);

export type FakeFileHandler = (request: IncomingMessage, response: ServerResponse) => void;

const createCertificate = async (hostname: string): Promise<{ key: Buffer; cert: Buffer }> => {
  const directory = await mkdtemp(join(tmpdir(), 'fake-file-host-'));
  const keyPath = join(directory, 'key.pem');
  const certPath = join(directory, 'cert.pem');
  await run('openssl', [
    'req',
    '-x509',
    '-newkey',
    'rsa:2048',
    '-nodes',
    '-days',
    '2',
    '-subj',
    `/CN=${hostname}`,
    '-addext',
    `subjectAltName=DNS:${hostname}`,
    '-keyout',
    keyPath,
    '-out',
    certPath,
  ]);
  const [key, cert] = await Promise.all([readFile(keyPath), readFile(certPath)]);
  await rm(directory, { recursive: true });
  return { key, cert };
};

export class FakeFileHost {
  readonly requests: string[] = [];
  private readonly files = new Map<string, FakeFileHandler>();

  private constructor(
    private readonly hostname: string,
    private readonly server: Server,
    readonly agent: Agent,
  ) {}

  static async start(hostname = 'files.example.test'): Promise<FakeFileHost> {
    const { key, cert } = await createCertificate(hostname);
    const server = createServer({ key, cert });
    const agent = new Agent({
      ca: cert,
      lookup: (_hostname, options, callback) => {
        if (options.all === true) {
          callback(null, [{ address: '127.0.0.1', family: 4 }]);
          return;
        }
        callback(null, '127.0.0.1', 4);
      },
    });
    const host = new FakeFileHost(hostname, server, agent);
    server.on('request', (request, response) => {
      host.answer(request, response);
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    return host;
  }

  get host(): string {
    return `${this.hostname}:${(this.server.address() as AddressInfo).port}`;
  }

  url(path: string): string {
    return `https://${this.host}${path}`;
  }

  serve(path: string, bytes: Uint8Array, contentType?: string): string {
    return this.handle(path, (_request, response) => {
      if (contentType !== undefined) {
        response.setHeader('content-type', contentType);
      }
      response.end(bytes);
    });
  }

  handle(path: string, handler: FakeFileHandler): string {
    this.files.set(path, handler);
    return this.url(path);
  }

  async stop(): Promise<void> {
    this.agent.destroy();
    const closed = once(this.server, 'close');
    this.server.close();
    this.server.closeAllConnections();
    await closed;
  }

  private answer(request: IncomingMessage, response: ServerResponse): void {
    const path = request.url ?? '/';
    this.requests.push(path);
    const handler = this.files.get(path);
    if (handler === undefined) {
      response.writeHead(404).end();
      return;
    }
    handler(request, response);
  }
}
