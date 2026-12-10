import type { OutgoingMessage } from '@relay/engine';
import { describe, expect, it } from 'vitest';
import { composeMime } from '../../src/smtp/compose-mime';

const message: OutgoingMessage = {
  from: { name: null, email: 'meno@relay.test' },
  to: [{ name: null, email: 'uctovnicka@relay.test' }],
  cc: [],
  bcc: [],
  subject: 'Fwd: Faktúra',
  text: 'Preposlaná správa',
  html: null,
  inReplyTo: null,
  references: [],
  attachments: [],
  headers: { 'Auto-Submitted': 'auto-forwarded', 'X-Relay-Automation': 'forward' },
};

describe('extra outgoing headers', () => {
  it('writes them into the sent message and its Sent copy', async () => {
    const { raw, sentCopy } = await composeMime(message);

    for (const source of [raw, sentCopy]) {
      const lines = source.toString('utf8').split('\r\n');
      expect(lines).toContain('Auto-Submitted: auto-forwarded');
      expect(lines).toContain('X-Relay-Automation: forward');
    }
  });

  it('leaves them out when the message has none', async () => {
    const { raw } = await composeMime({ ...message, headers: undefined });

    expect(raw.toString('utf8')).not.toContain('Auto-Submitted');
  });
});

describe('empty subject', () => {
  it('builds the message without a Subject header', async () => {
    const { raw, sentCopy } = await composeMime({ ...message, subject: '' });

    for (const source of [raw, sentCopy]) {
      const lines = source.toString('utf8').split('\r\n');
      expect(lines.some((line) => line.toLowerCase().startsWith('subject:'))).toBe(false);
      expect(lines).toContain('To: uctovnicka@relay.test');
    }
  });
});

const messageIdOf = (source: Buffer): string | undefined =>
  source
    .toString('utf8')
    .split('\r\n')
    .find((line) => line.startsWith('Message-ID: '))
    ?.slice('Message-ID: '.length);

describe('chosen Message-ID', () => {
  it('uses the chosen Message-ID in the delivered and the Sent copy', async () => {
    const composed = await composeMime({ ...message, messageIdHeader: '<abc@relay.test>' });

    expect(messageIdOf(composed.raw)).toBe('<abc@relay.test>');
    expect(messageIdOf(composed.sentCopy)).toBe('<abc@relay.test>');
    expect(composed.messageIdHeader).toBe('<abc@relay.test>');
  });

  it('generates a Message-ID without one', async () => {
    const composed = await composeMime(message);

    expect(composed.messageIdHeader).toMatch(/^<.+@relay\.test>$/);
    expect(messageIdOf(composed.raw)).toBe(composed.messageIdHeader);
    expect(messageIdOf(composed.sentCopy)).toBe(composed.messageIdHeader);
  });
});
