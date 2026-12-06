import { MailClientError } from '@relay/client';
import { createDemoMailClient } from '@relay/client/demo';
import { describe, expect, it } from 'vitest';

const DPH = { requestId: 'search-dph', q: 'DPH' } as const;

describe('demo server search failure', () => {
  it('rejects while the failure switch is on and answers once it is off', async () => {
    const failure = { on: true };
    const client = createDemoMailClient({
      serverSearch: { delayMs: 1, fails: () => failure.on },
    });

    const rejected = await client.searchServer(DPH).then(
      () => null,
      (error: unknown) => error,
    );
    failure.on = false;
    const answered = await client.searchServer(DPH);

    expect(rejected).toBeInstanceOf(MailClientError);
    expect(answered.status).toBe('ok');
    expect(answered.hits.map((hit) => hit.thread.subject)).toEqual(['DPH 09/2025', 'DPH 08/2025']);
  });
});
