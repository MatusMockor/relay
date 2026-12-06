import type { MailProvider } from '@relay/engine';
import { afterEach, describe, expect, it } from 'vitest';
import { ProviderError, UidValidityChangedError } from '@relay/engine';
import { ReceiveCapExceededError } from '../../src';
import {
  type OverReturningImapServer,
  type OverReturningOptions,
  startOverReturningImapServer,
} from '../support/over-returning-imap-server';
import { MOBILE_LIKE_LIMITS } from '../support/scripted-limits';
import { rejectionOf } from '../support/rejection';
import { scriptedProvider } from '../support/scripted-provider';

describe('ImapMailProvider.fetchCalendarParts under a receive cap', () => {
  let server: OverReturningImapServer | undefined;
  let provider: MailProvider | undefined;

  afterEach(async () => {
    await provider?.close();
    await server?.close();
  });

  const start = async (options: OverReturningOptions) => {
    const started = await startOverReturningImapServer(options);
    const created = scriptedProvider(started.port, MOBILE_LIKE_LIMITS);
    server = started;
    provider = created;
    return { server: started, provider: created };
  };

  it('refuses a calendar part literal larger than declared', async () => {
    const scripted = await start({
      messages: 1,
      literalBytes: 20_000_000,
      ignorePartial: true,
      structure: 'calendar',
    });

    expect(await rejectionOf(scripted.provider.fetchCalendarParts('INBOX', 1))).toBeInstanceOf(
      ReceiveCapExceededError,
    );

    await scripted.server.disconnected();
    expect(scripted.server.bytesSent()).toBeLessThan(4_000_000);
    expect(scripted.server.connections()).toBe(1);
  });

  it('reads calendar parts within their declared size', async () => {
    const scripted = await start({
      messages: 1,
      literalBytes: 200,
      ignorePartial: false,
      structure: 'calendar',
    });

    const parts = await scripted.provider.fetchCalendarParts('INBOX', 1);

    expect(parts).toHaveLength(1);
    expect(parts?.[0]).toMatch(/^BEGIN:VCALENDAR\r\n[\s\S]*END:VCALENDAR\r\n$/);
    expect(parts?.[0]).toHaveLength(200);
  });

  it('rejects a pinned read whose requested calendar section is missing', async () => {
    const scripted = await start({
      messages: 1,
      literalBytes: 200,
      ignorePartial: false,
      structure: 'calendar',
      omitSections: ['2'],
    });

    const rejection = await rejectionOf(
      scripted.provider.fetchCalendarParts('INBOX', 1, { uidValidity: 1 }),
    );

    expect(rejection).toBeInstanceOf(ProviderError);
    expect(rejection instanceof Error ? rejection.message : '').toContain('section 2');
  });

  it('keeps the partial result of an unpinned read whose calendar section is missing', async () => {
    const scripted = await start({
      messages: 1,
      literalBytes: 200,
      ignorePartial: false,
      structure: 'calendar',
      omitSections: ['2'],
    });

    await expect(scripted.provider.fetchCalendarParts('INBOX', 1)).resolves.toEqual([]);
  });

  it('rejects a pinned read whose calendar sections come back without a message', async () => {
    const scripted = await start({
      messages: 1,
      literalBytes: 200,
      ignorePartial: false,
      structure: 'calendar',
      silentSectionFetches: true,
    });

    const rejection = await rejectionOf(
      scripted.provider.fetchCalendarParts('INBOX', 1, { uidValidity: 1 }),
    );

    expect(rejection).toBeInstanceOf(ProviderError);
    expect(rejection instanceof Error ? rejection.message : '').toContain('sections 2');
  });

  it('answers null for an unpinned read whose sections come back without a message', async () => {
    const scripted = await start({
      messages: 1,
      literalBytes: 200,
      ignorePartial: false,
      structure: 'calendar',
      silentSectionFetches: true,
    });

    await expect(scripted.provider.fetchCalendarParts('INBOX', 1)).resolves.toBeNull();
  });

  it('rejects a calendar read whose UIDVALIDITY changed', async () => {
    const scripted = await start({
      messages: 1,
      literalBytes: 200,
      ignorePartial: false,
      structure: 'calendar',
      uidValidity: 9,
    });

    const rejection = await rejectionOf(
      scripted.provider.fetchCalendarParts('INBOX', 1, { uidValidity: 1 }),
    );

    expect(rejection).toBeInstanceOf(UidValidityChangedError);
    expect(scripted.server.commands().some((line) => /FETCH/i.test(line))).toBe(false);
    await expect(
      scripted.provider.fetchCalendarParts('INBOX', 1, { uidValidity: 9 }),
    ).resolves.toHaveLength(1);
  });

  it('rejects a pinned read whose structure comes back without BODYSTRUCTURE', async () => {
    const scripted = await start({
      messages: 1,
      literalBytes: 200,
      ignorePartial: false,
      structure: 'calendar',
      omitBodyStructure: true,
    });

    const rejection = await rejectionOf(
      scripted.provider.fetchCalendarParts('INBOX', 1, { uidValidity: 1 }),
    );

    expect(rejection).toBeInstanceOf(ProviderError);
    expect(rejection instanceof Error ? rejection.message : '').toContain('BODYSTRUCTURE');
  });

  it('answers null for an unpinned read whose structure lacks BODYSTRUCTURE', async () => {
    const scripted = await start({
      messages: 1,
      literalBytes: 200,
      ignorePartial: false,
      structure: 'calendar',
      omitBodyStructure: true,
    });

    await expect(scripted.provider.fetchCalendarParts('INBOX', 1)).resolves.toBeNull();
  });
});
