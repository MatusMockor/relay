import { CachedAgentDirectory, T3McpClient, T3SessionService } from '@relay/agent-launch';
import { FakeT3Server, FixedClock, MemoryT3SessionStore } from '@relay/agent-launch/testing';
import { describe, expect, it, onTestFinished } from 'vitest';
import { machinesCheck } from '../src/doctor/machines-check';

const ANSWER_WITHIN_MS = 200;

const signedInDirectory = async () => {
  const t3 = await FakeT3Server.start();
  onTestFinished(() => t3.stop());
  const clock = new FixedClock('2026-12-29T10:00:00.000Z');
  const { mcpUrl } = t3;
  const store = new MemoryT3SessionStore({
    accessToken: t3.issueToken(),
    expiresAt: '2027-01-28T10:00:00.000Z',
    environmentId: 'env-local',
    resource: mcpUrl,
    grantedMode: 'approval-required',
  });
  const sessions = new T3SessionService({ mcpUrl, store, clock });
  const client = new T3McpClient({ mcpUrl, tokens: sessions });
  const directory = new CachedAgentDirectory({
    client,
    sessions,
    clock,
    localLabel: 'Linux',
    answerWithinMs: ANSWER_WITHIN_MS,
  });
  return { t3, clock, check: machinesCheck(directory) };
};

describe('machinesCheck', () => {
  it('fails when the lookup takes too long', async () => {
    const { t3, check } = await signedInDirectory();
    t3.linkMachine({ delayMs: 1_000 });
    const result = await check.run();
    expect(result.status).toBe('failed');
    expect(result.detail).toContain('nie je overený');
    expect(result.detail).not.toContain('dostupný');
  });

  it('warns when it only knows an older state', async () => {
    const { t3, clock, check } = await signedInDirectory();
    expect(await check.run()).toEqual({ status: 'ok', detail: 'Linux - dostupný' });
    await t3.stop();
    clock.advance(60_000);
    const result = await check.run();
    expect(result.status).toBe('warning');
    expect(result.detail).toContain('teraz neoverený');
  });
});
