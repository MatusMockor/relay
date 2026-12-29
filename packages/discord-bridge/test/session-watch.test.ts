import { type T3Session, T3SessionService } from '@relay/agent-launch';
import { FixedClock, MemoryT3SessionStore } from '@relay/agent-launch/testing';
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { JsonLineLog } from '../src/logging';
import { SessionWatch } from '../src/runtime/session-watch';
import { MemoryOutput } from './support/memory-output';

const HOUR_MS = 60 * 60 * 1_000;
const MCP_URL = 'http://127.0.0.1:3773/mcp';
const CHECK_EVERY_MS = 5;

const session: T3Session = {
  accessToken: 'test-access-token',
  expiresAt: '2027-01-28T10:00:00.000Z',
  environmentId: 'env-1',
  resource: MCP_URL,
  grantedMode: 'approval-required',
};

const watching = async (startAt: string) => {
  const clock = new FixedClock(startAt);
  const store = new MemoryT3SessionStore(session);
  const output = new MemoryOutput();
  const status = vi.fn();
  const sessions = new T3SessionService({ mcpUrl: MCP_URL, store, clock });
  const watch = new SessionWatch({
    sessions: {
      status: () => {
        status();
        return sessions.status();
      },
    },
    clock,
    log: new JsonLineLog(output, clock),
    checkEveryMs: CHECK_EVERY_MS,
  });
  onTestFinished(() => {
    watch.stop();
  });
  await watch.start();
  const lines = () =>
    output.text
      .trimEnd()
      .split('\n')
      .map((line) => {
        const { level, state } = JSON.parse(line) as { level: string; state: string };
        return `${level} ${state}`;
      });
  const checkedAgain = async (): Promise<void> => {
    const calls = status.mock.calls.length;
    await vi.waitFor(() => {
      expect(status.mock.calls.length).toBeGreaterThan(calls + 2);
    });
  };
  return { clock, store, lines, checkedAgain, output };
};

describe('SessionWatch', () => {
  it('repeats the expiry warning once a day while the service runs', async () => {
    const { clock, lines, checkedAgain, output } = await watching('2027-01-25T10:00:00.000Z');
    expect(lines()).toEqual(['warn expiring']);
    expect(output.text).toContain('"expiresAt":"2027-01-28T10:00:00.000Z"');

    clock.advance(23 * HOUR_MS);
    await checkedAgain();
    expect(lines()).toHaveLength(1);

    clock.advance(HOUR_MS);
    await checkedAgain();
    expect(lines()).toEqual(['warn expiring', 'warn expiring']);

    clock.advance(48 * HOUR_MS);
    await checkedAgain();
    expect(lines().slice(2)).toEqual(['warn expired']);
  });

  it('notices the first warning and a new sign-in without a restart', async () => {
    const { clock, store, lines, checkedAgain } = await watching('2027-01-20T10:00:00.000Z');
    clock.advance(24 * HOUR_MS);
    await checkedAgain();
    expect(lines()).toEqual(['info active']);

    clock.advance(4 * 24 * HOUR_MS);
    await checkedAgain();
    await store.save({ ...session, expiresAt: '2027-02-28T10:00:00.000Z' });
    await checkedAgain();
    expect(lines()).toEqual(['info active', 'warn expiring', 'info active']);
  });
});
