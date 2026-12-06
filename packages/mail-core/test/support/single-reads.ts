import type { MailProvider } from '@relay/engine';
import { expect } from 'vitest';
import type { OverReturningOptions } from './over-returning-imap-server';

const READ = { uidValidity: 1, maxBytes: 4_000_000 };

type Read = (provider: MailProvider) => Promise<unknown>;

export type SingleRead = readonly [string, OverReturningOptions, Read, unknown];

export const SINGLE_READS: readonly SingleRead[] = [
  [
    'attachment metadata',
    { messages: 1, literalBytes: 200, ignorePartial: false },
    (provider) => provider.fetchAttachmentParts('INBOX', 1, { uidValidity: 1 }),
    {
      messageIdHeader: '<scripted@relay.test>',
      parts: [expect.objectContaining({ section: 'TEXT', contentType: 'text/plain', size: 10 })],
    },
  ],
  [
    'body text',
    { messages: 1, literalBytes: 200, ignorePartial: false },
    (provider) => provider.fetchBodyText('INBOX', 1, READ),
    { kind: 'source', source: expect.any(Uint8Array) as unknown, bytes: 200 },
  ],
  [
    'calendar parts',
    { messages: 1, literalBytes: 200, ignorePartial: false, structure: 'calendar' },
    (provider) => provider.fetchCalendarParts('INBOX', 1),
    [expect.stringMatching(/^BEGIN:VCALENDAR\r\n[\s\S]*BEGIN:VEVENT[\s\S]*END:VCALENDAR\r\n$/)],
  ],
];
