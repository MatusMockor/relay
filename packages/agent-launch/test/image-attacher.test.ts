import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { HttpsFileFetcher, ImageAttacher, T3McpClient } from '../src';
import {
  FakeFileHost,
  FakeT3Server,
  IMAGE_FIXTURES,
  PNG_IMAGE,
  sourceAttachment,
  sourceMessage,
} from './support';

const PNG = PNG_IMAGE;
const withPngSize = (width: number, height: number): Buffer => {
  const image = Buffer.from(PNG);
  image.writeUInt32BE(width, 16);
  image.writeUInt32BE(height, 20);
  return image;
};
const PAGE = Buffer.from('<!doctype html><title>Prihlásenie</title>');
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

  it.each(Object.entries(IMAGE_FIXTURES))(
    'recognizes %s by its content, whatever the source called it',
    async (mimeType, bytes) => {
      const typed = files.serve('/typed', bytes, `${mimeType}; charset=binary`);
      const untyped = files.serve('/untyped', bytes, 'application/octet-stream');

      const images = await attacher.attach('slack', [messageWith(typed, untyped)], {
        canUpload: true,
      });

      expect(images.missing).toEqual([]);
      expect(images.attachments).toMatchObject([{ mimeType }, { mimeType }]);
    },
  );

  it.each([
    ['a page', PAGE, 'text/html'],
    ['a page served as an image', PAGE, 'image/png'],
    ['a page without a type', PAGE, undefined],
    ['an image served as a page', PNG, 'text/html'],
    ['an image served as another format', PNG, 'image/jpeg'],
    ['a cut signature', PNG.subarray(0, 4), 'image/png'],
    ['a signature without an image', PNG.subarray(0, 8), 'image/png'],
    ['an image cut in its header', PNG.subarray(0, 32), 'image/png'],
    ['an image without a width', withPngSize(0, 1), 'image/png'],
    ['an image without a height', withPngSize(1, 0), 'image/png'],
    [
      'a signature followed by something else',
      Buffer.concat([PNG.subarray(0, 8), Buffer.alloc(60, 1)]),
      'image/png',
    ],
    ['a sound in the container of webp', Buffer.from('RIFF\0\0\0\0WAVEfmt '), 'image/webp'],
    ['an empty file', Buffer.alloc(0), 'image/png'],
  ])('does not upload %s', async (_name, bytes, contentType) => {
    const url = files.serve('/doubtful.png', bytes, contentType);

    const images = await attacher.attach('slack', [messageWith(url)], { canUpload: true });

    expect(images).toEqual({
      attachments: [],
      missing: [{ name: '0.png', reason: 'not-an-image' }],
    });
    expect(t3.state.uploads.size).toBe(0);
  });

  it.each(['', 'application/octet-stream', 'Binary/Octet-Stream; x=1'])(
    'decides by the content when the source declares only "%s"',
    async (mimeType) => {
      const image = files.serve('/undeclared', PNG, 'application/octet-stream');
      const other = files.serve('/other', PAGE, 'application/octet-stream');
      const message = sourceMessage({
        attachments: [
          sourceAttachment({ url: image, name: 'snimka', mimeType }),
          sourceAttachment({ url: other, name: 'data', mimeType }),
          sourceAttachment({ url: image, name: 'big', mimeType, sizeBytes: TEN_MIB + 1 }),
        ],
      });

      const images = await attacher.attach('slack', [message], { canUpload: true });

      expect(images.attachments).toMatchObject([{ name: 'snimka', mimeType: 'image/png' }]);
      expect(images.missing).toEqual([
        { name: 'data', reason: 'not-an-image' },
        { name: 'big', reason: 'too-large' },
      ]);
    },
  );

  it('does not download a file of a declared other type', async () => {
    const url = files.serve('/declared-text', PNG);
    const message = sourceMessage({
      attachments: [sourceAttachment({ url, name: 'log.txt', mimeType: 'text/plain' })],
    });

    const images = await attacher.attach('slack', [message], { canUpload: true });

    expect(images.missing).toEqual([{ name: 'log.txt', reason: 'not-an-image' }]);
    expect(files.requests).not.toContain('/declared-text');
  });

  it('keeps the places for declared images before files of an unknown type', async () => {
    const unknown = files.serve('/unknown', PAGE, 'application/octet-stream');
    const known = files.serve('/known.png', PNG);
    const message = sourceMessage({
      attachments: [
        ...Array.from({ length: 8 }, (_, index) =>
          sourceAttachment({
            url: unknown,
            name: `${index}.bin`,
            mimeType: 'application/octet-stream',
          }),
        ),
        sourceAttachment({ url: known, name: 'known.png' }),
      ],
    });

    const images = await attacher.attach('slack', [message], { canUpload: true });

    expect(images.attachments).toMatchObject([{ name: 'known.png' }]);
    expect(images.missing).toHaveLength(8);
    expect(images.missing).toContainEqual({ name: '7.bin', reason: 'too-many' });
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
      response.write(PNG.subarray(0, 4));
    });

    await expect(fetcher.fetch('slack', sourceAttachment({ url: big }), 100)).rejects.toThrow(
      /larger/,
    );
    await expect(fetcher.fetch('slack', sourceAttachment({ url: slow }), 100)).rejects.toThrow();
  });
});
