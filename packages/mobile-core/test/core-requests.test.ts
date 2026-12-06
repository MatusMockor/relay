import { createTestLogger, ManualTime } from '@relay/local-runtime/testing';
import { IpcInvokeRouter, IpcStreamRouter } from '@relay/local-runtime/ipc';
import { MAIL_PAPER } from '@relay/client/mail-html';
import { MessageIdSchema } from '@relay/shared/domain';
import { describe, expect, it } from 'vitest';
import { CoreRequests } from '../src/core/core-requests';
import type { MailPageResult } from '../src/mail/mail-page-result';
import type { FromCore } from '../src/protocol/from-core';
import type { MailPageRequest } from '../src/protocol/mobile-request';

interface Gate {
  readonly promise: Promise<[]>;
  open(): void;
}

const gate = (): Gate => {
  let open = (): void => undefined;
  const promise = new Promise<[]>((resolve) => {
    open = () => {
      resolve([]);
    };
  });
  return { promise, open };
};

const LIST = { channel: 'local.accounts.list', input: undefined };

const PAGE_REQUEST: MailPageRequest = {
  kind: 'mail.page',
  messageId: MessageIdSchema.parse('m-1'),
  allowRemote: false,
  palette: MAIL_PAPER,
  inlineParts: [],
};

const requestsOver = (
  accounts: () => Promise<[]>,
  post: (message: FromCore) => boolean = () => true,
  pages: () => Promise<MailPageResult> = () => Promise.resolve({ status: 'gone' }),
) => {
  const time = new ManualTime();
  const { logger, sink } = createTestLogger();
  const served = Promise.resolve({
    invokes: new IpcInvokeRouter({ 'local.accounts.list': accounts }),
    streams: new IpcStreamRouter({}),
    mobile: async () => ({ ok: true as const, data: await pages() }),
  });
  const requests = new CoreRequests(served, { post, logger, timers: time });
  return { requests, time, sink };
};

describe('CoreRequests', () => {
  it('waits for an accepted invoke before the shutdown continues', async () => {
    const accounts = gate();
    const posted: FromCore[] = [];
    const { requests } = requestsOver(
      () => accounts.promise,
      (message) => posted.push(message) > 0,
    );
    requests.invoke(1, LIST);
    let stopped = false;

    const stopping = requests.stop().then(() => {
      stopped = true;
    });
    await new Promise((resolve) => setTimeout(resolve, 5));

    expect(stopped).toBe(false);

    accounts.open();
    await stopping;

    expect(posted).toEqual([{ type: 'invoke.result', id: 1, result: { ok: true, data: [] } }]);
  });

  it('stops waiting for a stuck invoke after the drain timeout', async () => {
    const { requests, time, sink } = requestsOver(() => gate().promise);
    requests.invoke(1, LIST);

    const stopping = requests.stop();
    await time.advance(2_000);
    await stopping;

    expect(sink.messages()).toContain('Core requests were still running at shutdown');
  });

  it('sends an error reply when the result cannot be posted', async () => {
    const posted: FromCore[] = [];
    const { requests } = requestsOver(
      () => Promise.resolve([]),
      (message) => {
        if (message.type === 'invoke.result' && message.result.ok) {
          return false;
        }
        posted.push(message);
        return true;
      },
    );

    requests.invoke(4, LIST);
    await requests.stop();

    expect(posted).toEqual([
      {
        type: 'invoke.result',
        id: 4,
        result: {
          ok: false,
          error: { code: 'internal', message: 'Odpoveď jadra aplikácie sa nepodarilo doručiť.' },
        },
      },
    ]);
  });

  it('waits for an accepted mobile request and answers it as a mobile result', async () => {
    const page = gate();
    const posted: FromCore[] = [];
    const { requests } = requestsOver(
      () => Promise.resolve([]),
      (message) => posted.push(message) > 0,
      async () => {
        await page.promise;
        return { status: 'offline' };
      },
    );
    requests.request(7, PAGE_REQUEST);

    const stopping = requests.stop();
    requests.request(8, PAGE_REQUEST);
    page.open();
    await stopping;

    expect(posted).toEqual([
      {
        type: 'mobile.result',
        id: 8,
        result: { ok: false, error: { code: 'internal', message: 'Jadro aplikácie sa vypína.' } },
      },
      { type: 'mobile.result', id: 7, result: { ok: true, data: { status: 'offline' } } },
    ]);
  });

  it('answers a success payload that fails its result schema with a sanitized error', async () => {
    const posted: FromCore[] = [];
    const { requests, sink } = requestsOver(
      () => Promise.resolve([]),
      (message) => posted.push(message) > 0,
      () =>
        Promise.resolve({
          status: 'ready',
          page: '<p>Tajná zmluva</p>',
          remote: false,
          skippedImages: -1,
          incomplete: false,
          textBody: 'Tajná zmluva',
        }),
    );

    requests.request(9, PAGE_REQUEST);
    await requests.stop();

    expect(posted).toEqual([
      {
        type: 'mobile.result',
        id: 9,
        result: {
          ok: false,
          error: { code: 'internal', message: 'Jadro aplikácie vrátilo neplatnú odpoveď.' },
        },
      },
    ]);
    expect(sink.records).toEqual([
      {
        level: 'warn',
        message: 'Malformed core payload on mail.page: skippedImages',
        context: {},
      },
    ]);
  });
});
