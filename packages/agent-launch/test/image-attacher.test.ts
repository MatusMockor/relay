import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { HttpsFileFetcher, ImageAttacher, T3McpClient } from '../src';
import { FakeFileHost, FakeT3Server, sourceAttachment, sourceMessage } from './support';

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47]);
const TEN_MIB = 10 * 1024 * 1024;

let files: FakeFileHost;
let t3: FakeT3Server;
let fetcher: HttpsFileFetcher;
let attacher: ImageAttacher;

beforeAll(async () => {
  files = await FakeFileHost.start();
});

afterAll(async () => {
  await files.stop();
});

beforeEach(async () => {
  t3 = await FakeT3Server.start();
  const token = t3.issueToken();
  const client = new T3McpClient({
    mcpUrl: t3.mcpUrl,
    tokens: { accessToken: () => Promise.resolve(token) },
  });
  fetcher = new HttpsFileFetcher({
    allowedHosts: { slack: [files.host] },
    agent: files.agent,
    timeoutMs: 300,
  });
  attacher = new ImageAttacher(client, fetcher);
});

afterEach(async () => {
  await t3.stop();
});

const messageWith = (...urls: string[]) =>
  sourceMessage({
    attachments: urls.map((url, index) => sourceAttachment({ url, name: `${index}.png` })),
  });

describe('ImageAttacher', () => {
  it('uploads the downloaded bytes and trusts their real size', async () => {
    const url = files.serve('/a.png', PNG);
    const message = sourceMessage({
      attachments: [sourceAttachment({ url, sizeBytes: 999, mimeType: 'IMAGE/PNG; x=1' })],
    });

    const images = await attacher.attach('slack', [message], { canUpload: true });

    expect(images.missing).toEqual([]);
    expect(images.attachments).toMatchObject([
      { type: 'image', name: 'snimka.png', mimeType: 'image/png', sizeBytes: PNG.length },
    ]);
    const uploaded = t3.state.uploads.get(images.attachments[0]?.id ?? '');
    expect(uploaded?.bytes).toEqual(PNG);
  });

  it('sends eight images at most and names what stayed behind', async () => {
    const url = files.serve('/many.png', PNG);
    const message = messageWith(...Array.from({ length: 9 }, () => url));
    const others = sourceMessage({
      attachments: [
        sourceAttachment({ url, name: 'log.txt', mimeType: 'text/plain' }),
        sourceAttachment({ url, name: 'big.png', sizeBytes: TEN_MIB + 1 }),
      ],
    });

    const images = await attacher.attach('slack', [message, others], { canUpload: true });

    expect(images.attachments).toHaveLength(8);
    expect(images.missing).toEqual([
      { name: '8.png', reason: 'too-many' },
      { name: 'log.txt', reason: 'not-an-image' },
      { name: 'big.png', reason: 'too-large' },
    ]);
  });

  it('downloads nothing for a linked machine', async () => {
    const url = files.serve('/linked.png', PNG);

    const images = await attacher.attach('slack', [messageWith(url)], { canUpload: false });

    expect(images).toEqual({
      attachments: [],
      missing: [{ name: '0.png', reason: 'linked-machine' }],
    });
    expect(files.requests).not.toContain('/linked.png');
  });

  it('goes on without the images that fail', async () => {
    const good = files.serve('/good.png', PNG);
    const missing = files.url('/missing.png');

    const images = await attacher.attach('slack', [messageWith(missing, good)], {
      canUpload: true,
    });

    expect(images.attachments).toHaveLength(1);
    expect(images.missing).toEqual([{ name: '0.png', reason: 'transfer-failed' }]);
  });
});

describe('HttpsFileFetcher', () => {
  it('refuses plain http, unknown hosts and hosts of another source', async () => {
    const path = '/guarded.png';
    const url = files.serve(path, PNG);
    const plain = sourceAttachment({ url: url.replace('https:', 'http:') });
    const foreign = sourceAttachment({ url: 'https://other.example.test/a.png' });
    const portless = sourceAttachment({ url: 'https://files.example.test/a.png' });

    await expect(fetcher.fetch('slack', plain, 10)).rejects.toThrow(/allowed/);
    await expect(fetcher.fetch('slack', foreign, 10)).rejects.toThrow(/allowed/);
    await expect(fetcher.fetch('slack', portless, 10)).rejects.toThrow(/allowed/);
    await expect(fetcher.fetch('mail', sourceAttachment({ url }), 10)).rejects.toThrow(/allowed/);
    expect(files.requests).not.toContain(path);
  });

  it('does not follow redirects', async () => {
    files.serve('/target.png', PNG);
    const url = files.handle('/moved.png', (_request, response) => {
      response.writeHead(302, { location: files.url('/target.png') }).end();
    });

    await expect(fetcher.fetch('slack', sourceAttachment({ url }), 10)).rejects.toThrow(/302/);
    expect(files.requests).not.toContain('/target.png');
  });

  it('stops at the size cap and at the timeout', async () => {
    const big = files.serve('/big.png', Buffer.alloc(200_000));
    const slow = files.handle('/slow.png', (_request, response) => {
      response.write(PNG);
    });

    await expect(fetcher.fetch('slack', sourceAttachment({ url: big }), 100)).rejects.toThrow(
      /larger/,
    );
    await expect(fetcher.fetch('slack', sourceAttachment({ url: slow }), 100)).rejects.toThrow();
  });
});
