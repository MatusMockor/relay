import { mkdir } from 'node:fs/promises';
import { acquireInstanceLock } from '@relay/discord-bridge';
import { describe, expect, it, vi } from 'vitest';
import { CliHarness } from './support/cli-harness';

describe('a second service over the same data', () => {
  it('is refused in Slovak before it contacts Discord', async () => {
    const harness = await CliHarness.start();
    const first = harness.run(['start']);
    await vi.waitFor(() => {
      expect(first.stdout.text).toContain('"event":"gateway-ready"');
    });
    const requests = harness.discord.requests.length;
    const second = harness.run(['start']);

    expect(await second.exitCode).toBe(78);
    expect(second.stderr.text).toContain('Služba už beží');
    expect(second.stderr.text).toContain('v Relay alebo z terminálu');
    expect(harness.discord.requests).toHaveLength(requests);

    first.signals.emit('SIGTERM', 'SIGTERM');
    expect(await first.exitCode).toBe(0);
  });

  it('starts again once the other owner of the data is gone', async () => {
    const harness = await CliHarness.start();
    await mkdir(harness.dataDir, { recursive: true, mode: 0o700 });
    const relay = await acquireInstanceLock([harness.dataDir]);
    expect(await harness.run(['start']).exitCode).toBe(78);
    relay.release();

    const service = harness.run(['start']);
    await vi.waitFor(() => {
      expect(service.stdout.text).toContain('"event":"gateway-ready"');
    });
    service.signals.emit('SIGTERM', 'SIGTERM');
    expect(await service.exitCode).toBe(0);
  });
});
