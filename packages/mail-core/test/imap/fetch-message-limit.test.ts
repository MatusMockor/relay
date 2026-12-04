import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createProviderHarness, type ProviderHarness } from '../support/provider-harness';
import { rawMail } from '../support/raw-mail';

describe('ImapMailProvider bounded message reads', () => {
  let harness: ProviderHarness;
  let fullSize: number;

  beforeEach(async () => {
    harness = await createProviderHarness();
    const source = rawMail({
      to: harness.user.email,
      subject: 'veľká správa',
      body: 'x'.repeat(200_000),
    });
    fullSize = source.byteLength;
    await harness.provider.append('INBOX', source, {});
  });

  afterEach(async () => {
    await harness.dispose();
  });

  it('cuts the source one byte past the limit and keeps the full size', async () => {
    const message = await harness.provider.fetchMessage('INBOX', 1, { maxSourceBytes: 1000 });

    expect(message?.source.byteLength).toBe(1001);
    expect(message?.size).toBe(fullSize);
  });

  it('reads the whole source without options', async () => {
    const message = await harness.provider.fetchMessage('INBOX', 1);

    expect(message?.source.byteLength).toBe(fullSize);
    expect(message?.size).toBe(fullSize);
  });
});
