import {
  type AgentSource,
  AgentSourceCollector,
  AgentSourceError,
  type AgentSourceReading,
} from '@relay/agent-overview';
import { type AgentRun, type AgentRunState, NO_RUN_FACTS } from '@relay/shared/domain';
import { beforeEach, describe, expect, it } from 'vitest';
import { AgentSourcePoller } from '../../src/main/agent-overview/agent-source-poller';
import {
  ACTIVE_REFRESH_MS,
  BACKGROUND_REFRESH_MS,
  VISIBLE_REFRESH_MS,
} from '../../src/main/agent-overview/refresh-pace';
import { ManualTime } from './support/manual-time';

const MINUTE = 60_000;

const runIn = (state: AgentRunState, updatedAt: string): AgentRun => ({
  ...NO_RUN_FACTS,
  source: 'hermes',
  id: 'default/session-1',
  title: 'Prehľad úloh',
  state,
  project: null,
  machine: null,
  url: null,
  updatedAt,
  detail: null,
  work: null,
});

class PacedSource implements AgentSource {
  readonly kind = 'hermes';
  state: AgentRunState = 'done';
  isDown = false;
  isLightDown = false;
  reads = 0;
  lightReads = 0;
  releases = 0;

  constructor(private readonly time: ManualTime) {}

  read(): Promise<AgentSourceReading> {
    this.reads += 1;
    return this.answer(this.isDown);
  }

  readActive(): Promise<AgentSourceReading> {
    this.lightReads += 1;
    return this.answer(this.isDown || this.isLightDown);
  }

  release(): void {
    this.releases += 1;
  }

  private answer(isDown: boolean): Promise<AgentSourceReading> {
    return isDown
      ? Promise.reject(new AgentSourceError('offline', 'Zdroj nebeží.'))
      : Promise.resolve({
          runs: [runIn(this.state, this.time.now().toISOString())],
          detail: null,
        });
  }
}

describe('the pace of reading a source', () => {
  let time: ManualTime;
  let source: PacedSource;
  let poller: AgentSourcePoller;
  let isVisible: boolean;

  const pollerOf = (read: AgentSource): AgentSourcePoller =>
    new AgentSourcePoller({
      source: read,
      collector: new AgentSourceCollector({ now: () => time.now() }),
      timers: time,
      now: () => time.now(),
      isVisible: () => isVisible,
      publish: () => undefined,
    });

  beforeEach(() => {
    time = new ManualTime();
    source = new PacedSource(time);
    isVisible = false;
    poller = pollerOf(source);
  });

  it('reads an idle source every two minutes in the background', async () => {
    await poller.refresh();
    await time.advance(10 * MINUTE);

    expect([source.reads, source.lightReads]).toEqual([6, 0]);
  });

  it('watches active sessions lightly and reads everything every two minutes', async () => {
    source.state = 'working';
    await poller.refresh();
    const before = source.releases;
    await time.advance(BACKGROUND_REFRESH_MS);

    expect([source.reads, source.lightReads]).toEqual([2, 4]);
    expect(source.releases).toBe(before);

    source.state = 'done';
    await time.advance(ACTIVE_REFRESH_MS);
    expect(poller.snapshot()?.runs).toMatchObject([{ state: 'done' }]);
    expect(source.releases).toBeGreaterThan(before);
  });

  it('notices a new question of an active session within half a minute', async () => {
    source.state = 'working';
    await poller.refresh();
    source.state = 'needsMe';
    await time.advance(ACTIVE_REFRESH_MS);

    expect(poller.snapshot()?.runs).toMatchObject([{ state: 'needsMe' }]);
    expect(source.reads).toBe(1);
  });

  it('confirms a failed light reading with a full one before it reports an outage', async () => {
    source.state = 'working';
    source.isLightDown = true;
    await poller.refresh();
    await time.advance(ACTIVE_REFRESH_MS);

    expect(poller.snapshot()?.status).toBe('ok');
    expect([source.reads, source.lightReads]).toEqual([2, 1]);
  });

  it('reads a source without a light reading every two minutes, also while it works', async () => {
    source.state = 'working';
    const plain: AgentSource = { kind: 'paperclip', read: () => source.read() };
    await pollerOf(plain).refresh();
    await time.advance(4 * MINUTE);

    expect([source.reads, source.lightReads]).toEqual([3, 0]);
  });

  it('asks an unreachable source less and less often and returns to the usual pace', async () => {
    isVisible = true;
    source.isDown = true;
    await poller.refresh();
    await time.advance(VISIBLE_REFRESH_MS);
    await time.advance(2 * VISIBLE_REFRESH_MS);
    expect(source.reads).toBe(3);
    await time.advance(5 * MINUTE);
    expect(source.reads).toBe(8);

    source.isDown = false;
    await poller.refresh();
    await time.advance(MINUTE);
    expect(source.reads).toBe(13);
  });

  it('keeps one connection while the list is open and closes it after the list', async () => {
    isVisible = true;
    await poller.refresh();
    await time.advance(4 * VISIBLE_REFRESH_MS);
    expect([source.reads, source.releases]).toEqual([5, 0]);

    isVisible = false;
    poller.reschedule();
    expect(source.releases).toBe(1);
  });

  it('closes what it kept open and reads nothing more once it is stopped', async () => {
    source.state = 'working';
    await poller.refresh();
    const before = source.releases;
    poller.stop();
    await time.advance(10 * MINUTE);

    expect(source.releases).toBe(before + 1);
    expect([source.reads, source.lightReads, time.pendingCount]).toEqual([1, 0, 0]);
  });
});
