import {
  type SlackStub,
  startSlackStub,
  startStubServer,
  type StubServer,
} from '@relay/config/test-infra';
import { ForbiddenError, ProviderError, ValidationError } from '@relay/engine';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SLACK_NETWORK_POLICY } from '../src';
import { accessOf, providerFor, slackTs } from './support/slack';

const CONTENT = Buffer.from('obsah súboru');

describe('Slack network policy', () => {
  it.each([
    ['https://files.slack.com/files-pri/T1-F1/a.png', true],
    ['http://files.slack.com/a.png', false],
    ['https://files.slack.com.evil.test/a.png', false],
    ['https://evil.test/files.slack.com', false],
    ['https://files.slack.com@evil.test/a.png', false],
    ['https://user@files.slack.com/a.png', false],
    ['https://files.slack.com:8443/a.png', false],
    ['https://sub.files.slack.com/a.png', false],
  ])('sends the token to %s: %s', (url, allowed) => {
    expect(SLACK_NETWORK_POLICY.isFileUrl(new URL(url))).toBe(allowed);
  });

  it.each([
    ['wss://wss-primary.slack.com/link?ticket=1', true],
    ['ws://wss-primary.slack.com/link', false],
    ['wss://evilslack.com/link', false],
    ['wss://slack.com.evil.test/link', false],
  ])('opens a socket to %s: %s', (url, allowed) => {
    expect(SLACK_NETWORK_POLICY.isSocketUrl(new URL(url))).toBe(allowed);
  });
});

describe('Slack file download', () => {
  let stub: SlackStub;
  let foreign: StubServer;
  let foreignHeaders: (string | undefined)[];

  const read = (maxBytes = 1000) =>
    providerFor(stub).readFile(accessOf(stub), {
      externalId: 'C1',
      ts: slackTs(1),
      fileId: 'F1',
      maxBytes,
    });

  const describeFile = (extra: object = {}) => {
    stub.fileInfo.set('F1', {
      id: 'F1',
      mimetype: 'image/png',
      url_private_download: `${stub.url}/files/a.png`,
      ...extra,
    });
  };

  const redirect = (path: string, redirectTo: string) => {
    stub.files.set(path, { contentType: 'image/png', body: CONTENT, redirectTo });
  };

  beforeEach(async () => {
    stub = await startSlackStub();
    foreignHeaders = [];
    foreign = await startStubServer((request, _raw, response) => {
      foreignHeaders.push(request.headers.authorization);
      response.writeHead(200, { 'content-type': 'image/png' });
      response.end(CONTENT);
    });
    stub.files.set('/files/a.png', { contentType: 'image/png', body: CONTENT });
    describeFile();
  });

  afterEach(async () => {
    await Promise.all([stub.close(), foreign.close()]);
  });

  it('downloads a file with the token', async () => {
    const file = await read();

    expect(file.mimeType).toBe('image/png');
    expect(Buffer.from(file.bytes)).toEqual(CONTENT);
  });

  it('never sends the token to an external or foreign address', async () => {
    describeFile({ is_external: true, url_private: `${foreign.url}/x` });
    await expect(read()).rejects.toThrow(ValidationError);
    describeFile({ mode: 'external' });
    await expect(read()).rejects.toThrow(ValidationError);
    describeFile({ url_private_download: `${foreign.url}/x` });
    await expect(read()).rejects.toThrow(ProviderError);

    expect(foreignHeaders).toEqual([]);
    expect(stub.fileRequests).toEqual([]);
  });

  it('drops the token on a redirect to another host', async () => {
    redirect('/files/a.png', `${foreign.url}/cdn`);

    expect(Buffer.from((await read()).bytes)).toEqual(CONTENT);
    expect(foreignHeaders).toEqual([undefined]);
  });

  it('keeps the token on a redirect inside the file host', async () => {
    redirect('/files/a.png', '/files/b.png');
    stub.files.set('/files/b.png', { contentType: 'image/png', body: CONTENT });

    expect(Buffer.from((await read()).bytes)).toEqual(CONTENT);
  });

  it('stops on a redirect loop and on a forbidden address', async () => {
    redirect('/files/a.png', '/files/a.png');
    await expect(read()).rejects.toThrow(ProviderError);
    expect(stub.fileRequests).toHaveLength(4);
    redirect('/files/a.png', 'file:///etc/passwd');
    await expect(read()).rejects.toThrow(ProviderError);
  });

  it('refuses a file over the limit and a sign-in page', async () => {
    await expect(read(3)).rejects.toThrow(ValidationError);
    stub.files.set('/files/a.png', { contentType: 'text/html', body: Buffer.from('<html>') });
    await expect(read()).rejects.toThrow(ForbiddenError);
  });
});
