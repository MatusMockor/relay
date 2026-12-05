import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MailparserMessageParser } from '../../src';
import { FixedClock } from '../support/infrastructure';
import { type SectionHarness, startSectionHarness } from '../support/sections/section-harness';
import { attachment, message, multipart, part } from '../support/sections/section-mime';
import { stubHermes } from './hermes-date';

const JAPANESE = '\u001b$BF|K\\8l\u001b(B';
const NativeTextDecoder = TextDecoder;
const decoderLabels: string[] = [];

class RecordingTextDecoder extends NativeTextDecoder {
  constructor(label = 'utf-8', options?: TextDecoderOptions) {
    super(label, options);
    decoderLabels.push(label.toLowerCase());
  }
}

describe('bounded body read decoded in the Hermes worker', () => {
  let harness: SectionHarness;

  beforeEach(async () => {
    harness = await startSectionHarness();
    decoderLabels.length = 0;
  });

  afterEach(async () => {
    vi.unstubAllGlobals();
    await harness.close();
  });

  it('decodes an ISO-2022-JP part without a native TextDecoder for that charset', async () => {
    const japanese = part(
      ['Content-Type: text/plain; charset=iso-2022-jp', 'Content-Transfer-Encoding: 7bit'],
      JAPANESE,
    );
    const uid = harness.stub.add(message(multipart('mixed', 'jp', [japanese, attachment(30_000)])));
    const read = await harness.provider.fetchBodyText('INBOX', uid, {
      uidValidity: 7,
      maxBytes: 4_000,
    });
    stubHermes();
    vi.stubGlobal('TextDecoder', RecordingTextDecoder);
    const parser = new MailparserMessageParser(new FixedClock(new Date('2026-11-15T10:00:00Z')));

    const parsed = await parser.parse(read?.kind === 'parts' ? read.source : new Uint8Array());

    expect(read).toMatchObject({ kind: 'parts', complete: true });
    expect(parsed.textBody?.trim()).toBe('日本語');
    expect(decoderLabels.filter((label) => !['utf-8', 'utf8'].includes(label))).toEqual([]);
  });
});
