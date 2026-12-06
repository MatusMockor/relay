import { describe, expect, it } from 'vitest';
import {
  MessageIdHeaderSchema,
  messageIdHeaderFor,
  SentLookupInputSchema,
  SentLookupSchema,
} from '../src/domain';
import { ApiErrorBodySchema, SendBodySchema } from '../src/api';
import { localInvokeChannels } from '../src/ipc';

const counting = (bytes: Uint8Array): void => {
  bytes.forEach((_, index) => {
    bytes[index] = index;
  });
};

describe('Message-ID header', () => {
  it('builds a Message-ID from random bytes and the sender domain', () => {
    const header = messageIdHeaderFor('jana@relay.test', counting);

    expect(header).toBe('<000102030405060708090a0b0c0d0e0f@relay.test>');
    expect(MessageIdHeaderSchema.safeParse(header).success).toBe(true);
  });

  it('lowercases the domain', () => {
    expect(messageIdHeaderFor('Jana@Relay.TEST', counting)).toBe(
      '<000102030405060708090a0b0c0d0e0f@relay.test>',
    );
  });

  it('accepts only one bracketed id with a domain', () => {
    const accepted = (value: string) => MessageIdHeaderSchema.safeParse(value).success;

    expect(accepted('<abc@relay.test>')).toBe(true);
    expect(accepted('abc@relay.test')).toBe(false);
    expect(accepted('<abc>')).toBe(false);
    expect(accepted('<a b@relay.test>')).toBe(false);
    expect(accepted('<a@b@relay.test>')).toBe(false);
    expect(accepted(`<${'a'.repeat(990)}@relay.test>`)).toBe(false);
  });

  it('follows the RFC 5322 msg-id grammar', () => {
    const accepted = (value: string) => MessageIdHeaderSchema.safeParse(value).success;

    expect(accepted("<a.b+c!#$%&'*/=?^_`{|}~-1@mail.relay.test>")).toBe(true);
    expect(accepted('<abc@[192.168.0.1]>')).toBe(true);
    expect(accepted('<a:b@relay.test>')).toBe(false);
    expect(accepted('<a"b@relay.test>')).toBe(false);
    expect(accepted('<a,b@relay.test>')).toBe(false);
    expect(accepted('<.abc@relay.test>')).toBe(false);
    expect(accepted('<abc.@relay.test>')).toBe(false);
    expect(accepted('<a..b@relay.test>')).toBe(false);
    expect(accepted('<abc@relay..test>')).toBe(false);
    expect(accepted('<abc@relay:test>')).toBe(false);
    expect(accepted('<abc@[a\\b]>')).toBe(false);
    expect(accepted('<abc@[a[b]>')).toBe(false);
    expect(accepted('<@relay.test>')).toBe(false);
    expect(accepted('<abc@>')).toBe(false);
    expect(accepted('<abc@relay.test> ')).toBe(false);
  });

  it('carries the Message-ID on an inline send and the lookup channel', () => {
    const draft = {
      accountId: 'account-1',
      to: [{ name: null, email: 'jana@relay.test' }],
      cc: [],
      bcc: [],
      subject: 'Ahoj',
      body: 'Text',
      inReplyToThreadId: null,
      inReplyToMessageId: null,
      attachments: [],
    };

    expect(
      SendBodySchema.parse({ source: 'inline', draft, messageIdHeader: '<abc@relay.test>' }),
    ).toMatchObject({ messageIdHeader: '<abc@relay.test>' });
    expect(
      SendBodySchema.safeParse({ source: 'inline', draft, messageIdHeader: 'abc' }).success,
    ).toBe(false);
    expect(
      SendBodySchema.safeParse({ source: 'inline', draft, messageIdHeader: '<a:b@relay.test>' })
        .success,
    ).toBe(false);
    expect(
      SentLookupInputSchema.safeParse({
        accountId: 'account-1',
        messageIdHeader: '<a:b@relay.test>',
      }).success,
    ).toBe(false);
    expect(
      SentLookupInputSchema.parse({ accountId: 'account-1', messageIdHeader: '<abc@relay.test>' }),
    ).toEqual({ accountId: 'account-1', messageIdHeader: '<abc@relay.test>' });
    expect(SentLookupSchema.safeParse({ status: 'maybe' }).success).toBe(false);
    expect(localInvokeChannels['local.send.lookup'].output.parse({ status: 'unknown' })).toEqual({
      status: 'unknown',
    });
  });

  it('refuses to schedule a send with a chosen Message-ID', () => {
    const draft = {
      accountId: 'account-1',
      to: [{ name: null, email: 'jana@relay.test' }],
      cc: [],
      bcc: [],
      subject: 'Ahoj',
      body: 'Text',
      inReplyToThreadId: null,
      inReplyToMessageId: null,
      attachments: [],
    };
    const scheduledAt = '2026-12-07T08:00:00.000Z';

    expect(
      SendBodySchema.safeParse({
        source: 'inline',
        draft,
        messageIdHeader: '<abc@relay.test>',
        scheduledAt,
      }).success,
    ).toBe(false);
    expect(SendBodySchema.safeParse({ source: 'inline', draft, scheduledAt }).success).toBe(true);
  });

  it('marks an API error whose delivery is uncertain', () => {
    expect(
      ApiErrorBodySchema.parse({ code: 'provider_error', message: 'x', delivery: 'uncertain' }),
    ).toMatchObject({ delivery: 'uncertain' });
    expect(
      ApiErrorBodySchema.safeParse({ code: 'provider_error', message: 'x', delivery: 'sent' })
        .success,
    ).toBe(false);
  });
});
