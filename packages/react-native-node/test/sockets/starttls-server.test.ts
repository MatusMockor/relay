import { describe, expect, it } from 'vitest';
import { startStartTlsServer } from '../support/starttls-server';

describe('startStartTlsServer', () => {
  it('rejects when its port is already taken', async () => {
    const first = await startStartTlsServer({ protocol: 'smtp' });

    const second = startStartTlsServer({ protocol: 'smtp', port: first.port });

    await expect(second).rejects.toMatchObject({ code: 'EADDRINUSE' });
    await first.close();
  });
});
