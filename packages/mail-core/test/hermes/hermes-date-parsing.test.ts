import { simpleParser } from 'mailparser';
import { createRequire } from 'node:module';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { HermesDate, stubHermes } from './hermes-date';

interface ImapflowTools {
  formatMessageResponse(untagged: unknown, mailbox: object): Promise<{ internalDate?: unknown }>;
  parseEnvelope(entry: unknown[]): { date?: unknown };
  toValidDate(value: unknown): unknown;
}

interface ImapHandler {
  parser: (input: Buffer) => Promise<unknown>;
}

const loadModule = createRequire(import.meta.url);
const tools = loadModule('imapflow/lib/tools.js') as ImapflowTools;
const { parser } = loadModule('imapflow/lib/handler/imap-handler.js') as ImapHandler;

const RealDate = Date;
const NOW = '2026-12-03T12:00:00.000Z';
const COMMENTED = 'Tue, 1 Dec 2026 10:00:00 +0100 ';
const LOCAL_NO_ZONE = new RealDate(2026, 11, 2, 23, 20, 42).toISOString();

const internalDateOf = async (value: string): Promise<unknown> => {
  const untagged = await parser(Buffer.from(`* 1 FETCH (UID 7 INTERNALDATE "${value}")`));
  return (await tools.formatMessageResponse(untagged, {})).internalDate;
};

const envelopeDateOf = (value: string): unknown =>
  tools.parseEnvelope([{ type: 'STRING', value }]).date;

const headerDateOf = async (value: string): Promise<unknown> =>
  (await simpleParser(`Date: ${value}\r\nSubject: Hermes\r\n\r\nBody\r\n`)).date;

const describeValue = (value: unknown): string => {
  if (value instanceof RealDate) {
    return Number.isNaN(value.getTime()) ? 'Invalid Date' : `date:${value.toISOString()}`;
  }
  if (typeof value === 'string') {
    return `raw:${value}`;
  }
  if (value === undefined) {
    return 'undefined';
  }
  return JSON.stringify(value);
};

const MALFORMED: ReadonlyArray<{
  input: string;
  internalDate: string;
  envelopeDate: string;
  validDate: string;
  headerDate: string;
}> = [
  {
    input: 'not a date',
    internalDate: 'raw:not a date',
    envelopeDate: 'raw:not a date',
    validDate: 'null',
    headerDate: `date:${NOW}`,
  },
  {
    input: '',
    internalDate: 'raw:',
    envelopeDate: 'undefined',
    validDate: 'null',
    headerDate: `date:${NOW}`,
  },
  {
    input: '32-Dec-2026 10:00:00 +0000',
    internalDate: 'raw:32-Dec-2026 10:00:00 +0000',
    envelopeDate: 'raw:32-Dec-2026 10:00:00 +0000',
    validDate: 'null',
    headerDate: `date:${NOW}`,
  },
  {
    input: '1 Foo 2026 10:00 +0100',
    internalDate: 'raw:1 Foo 2026 10:00 +0100',
    envelopeDate: 'raw:1 Foo 2026 10:00 +0100',
    validDate: 'null',
    headerDate: `date:${NOW}`,
  },
  {
    input: 'Tue, 1 Dec 2026 25:61:00 +0100',
    internalDate: 'raw:Tue, 1 Dec 2026 25:61:00 +0100',
    envelopeDate: 'raw:Tue, 1 Dec 2026 25:61:00 +0100',
    validDate: 'null',
    headerDate: `date:${NOW}`,
  },
  {
    input: '1 Dec 2026 10:00 XYZ',
    internalDate: 'raw:1 Dec 2026 10:00 XYZ',
    envelopeDate: 'raw:1 Dec 2026 10:00 XYZ',
    validDate: 'null',
    headerDate: `date:${NOW}`,
  },
  {
    input: '02-Dec-2026 23:20:42',
    internalDate: `date:${LOCAL_NO_ZONE}`,
    envelopeDate: `date:${LOCAL_NO_ZONE}`,
    validDate: `date:${LOCAL_NO_ZONE}`,
    headerDate: `date:${LOCAL_NO_ZONE}`,
  },
];

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('mail date parsing on Hermes', () => {
  it('keeps the real INTERNALDATE', async () => {
    stubHermes();

    expect(describeValue(await internalDateOf('02-Dec-2026 23:20:42 +0000'))).toBe(
      'date:2026-12-02T23:20:42.000Z',
    );
  });

  it('keeps a space-padded INTERNALDATE day', async () => {
    stubHermes();

    expect(describeValue(await internalDateOf(' 2-Dec-2026 23:20:42 +0000'))).toBe(
      'date:2026-12-02T23:20:42.000Z',
    );
  });

  it('strips nested comments', async () => {
    stubHermes();

    expect(describeValue(envelopeDateOf('Tue, 1 Dec 2026 10:00:00 +0100 ((CET))'))).toBe(
      'date:2026-12-01T09:00:00.000Z',
    );
    expect(describeValue(await headerDateOf('Tue, 1 Dec 2026 10:00:00 +0100 ((CET))'))).toBe(
      'date:2026-12-01T09:00:00.000Z',
    );
  });

  it('strips deeply nested comments up to the length limit', async () => {
    stubHermes();
    const value = `${COMMENTED}${'('.repeat(100)}CET${')'.repeat(100)}`;

    expect(value.length).toBeLessThanOrEqual(256);
    expect(describeValue(envelopeDateOf(value))).toBe('date:2026-12-01T09:00:00.000Z');
    expect(describeValue(await headerDateOf(value))).toBe('date:2026-12-01T09:00:00.000Z');
  });

  it('treats escaped parentheses inside comments as literal', async () => {
    stubHermes();
    const value = `${COMMENTED}(CET \\) note)`;

    expect(describeValue(envelopeDateOf(value))).toBe('date:2026-12-01T09:00:00.000Z');
    expect(describeValue(await headerDateOf(value))).toBe('date:2026-12-01T09:00:00.000Z');
  });

  it('leaves unbalanced comments invalid', () => {
    stubHermes();

    expect(describeValue(envelopeDateOf(`${COMMENTED}(CET`))).toBe(`raw:${COMMENTED}(CET`);
    expect(describeValue(tools.toValidDate(`${COMMENTED}CET)`))).toBe('null');
  });

  it('gives up quickly on oversized nested comments', async () => {
    stubHermes();
    const value = `${COMMENTED}${'('.repeat(5000)}${')'.repeat(5000)}`;
    const before = RealDate.now();

    expect(describeValue(envelopeDateOf(value))).toBe(`raw:${value}`);
    expect(describeValue(tools.toValidDate(value))).toBe('null');
    const headerDate = await headerDateOf(value);
    const after = RealDate.now();

    expect(headerDate).toBeInstanceOf(RealDate);
    expect(headerDate).toSatisfy(
      (date: Date) => date.getTime() >= before && date.getTime() <= after,
    );
    expect(after - before).toBeLessThan(1000);
  });

  it('keeps the envelope date', () => {
    stubHermes();

    expect(describeValue(envelopeDateOf('Tue, 1 Dec 2026 10:00:00 +0100 (CET)'))).toBe(
      'date:2026-12-01T09:00:00.000Z',
    );
  });

  it('keeps the header date in mailparser', async () => {
    stubHermes();

    expect(describeValue(await headerDateOf('1 Dec 2026 10:00:00 +0100'))).toBe(
      'date:2026-12-01T09:00:00.000Z',
    );
  });

  it('normalizes obsolete zones', async () => {
    stubHermes();

    expect(describeValue(envelopeDateOf('1 Dec 2026 10:00 EST'))).toBe(
      'date:2026-12-01T15:00:00.000Z',
    );
    expect(describeValue(tools.toValidDate('1 Dec 2026 10:00 EST'))).toBe(
      'date:2026-12-01T15:00:00.000Z',
    );
    expect(describeValue(await headerDateOf('1 Dec 2026 10:00 EST'))).toBe(
      'date:2026-12-01T15:00:00.000Z',
    );
  });

  it('leaves garbage invalid', async () => {
    stubHermes();

    expect(describeValue(await internalDateOf('not a date'))).toBe('raw:not a date');
    expect(describeValue(envelopeDateOf('not a date'))).toBe('raw:not a date');
    expect(describeValue(tools.toValidDate('not a date'))).toBe('null');
  });

  it('does not normalize without HermesInternal', async () => {
    vi.stubGlobal('Date', HermesDate);

    expect(describeValue(await internalDateOf('02-Dec-2026 23:20:42 +0000'))).toBe(
      'raw:02-Dec-2026 23:20:42 +0000',
    );
  });
});

describe('mail date parsing on desktop', () => {
  it('desktop parsing is unchanged', async () => {
    const internal = '02-Dec-2026 23:20:42 +0000';
    const envelope = 'Tue, 1 Dec 2026 10:00:00 +0100 (CET)';
    const header = '1 Dec 2026 10:00:00 +0100';
    const obsolete = '1 Dec 2026 10:00 EST';

    expect(await internalDateOf(internal)).toEqual(new Date(internal));
    expect(envelopeDateOf(envelope)).toEqual(new Date(envelope));
    expect(envelopeDateOf(obsolete)).toEqual(new Date(obsolete));
    expect(tools.toValidDate(obsolete)).toEqual(new Date(obsolete));
    expect(await headerDateOf(header)).toEqual(new Date(header));
    expect(await headerDateOf(obsolete)).toEqual(new Date(obsolete));
  });

  it.each(MALFORMED)(
    'desktop parsing is unchanged for malformed dates: $input',
    async ({ input, internalDate, envelopeDate, validDate, headerDate }) => {
      vi.useFakeTimers({ now: new Date(NOW), toFake: ['Date'] });

      expect(describeValue(await internalDateOf(input))).toBe(internalDate);
      expect(describeValue(envelopeDateOf(input))).toBe(envelopeDate);
      expect(describeValue(tools.toValidDate(input))).toBe(validDate);
      expect(describeValue(await headerDateOf(input))).toBe(headerDate);
    },
  );
});
