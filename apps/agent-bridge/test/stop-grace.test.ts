import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import {
  CLOSE_GRACE_MS,
  HANDSHAKE_GRACE_MS,
  LAUNCH_TIMEOUT_MS,
  STOP_GRACE_MS,
} from '../src/runtime/stop-grace';

const secondsIn = async (template: string, pattern: RegExp): Promise<number> => {
  const content = await readFile(new URL(`../deploy/${template}`, import.meta.url), 'utf8');
  return Number(pattern.exec(content)?.[1]);
};

describe('the time a stopping service gets', () => {
  it('is enough for a launch that uses its whole limit', () => {
    expect(STOP_GRACE_MS).toBeGreaterThan(LAUNCH_TIMEOUT_MS);
  });

  it.each([
    ['agent-bridge.service.template', /^TimeoutStopSec=(\d+)$/m],
    ['agent-bridge.plist.template', /<key>ExitTimeOut<\/key>\s*<integer>(\d+)<\/integer>/],
  ])('fits into the limit in %s', async (template, pattern) => {
    const limitMs = (await secondsIn(template, pattern)) * 1000;
    expect(limitMs).toBeGreaterThan(HANDSHAKE_GRACE_MS + CLOSE_GRACE_MS + STOP_GRACE_MS);
  });
});
