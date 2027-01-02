import {
  type AgentSource,
  AgentSourceCollector,
  AgentSourceError,
  type AgentSourceReading,
} from '@relay/agent-overview';
import { DeviceSettingsStore } from '@relay/local-runtime';
import {
  AGENT_SOURCE_KEYS,
  type AgentOverviewEvent,
  type AgentRun,
  DeviceSettingsSchema,
  NO_RUN_FACTS,
  type SourceKey,
} from '@relay/shared/domain';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AgentOverviewService } from '../../src/main/agent-overview/agent-overview-service';
import {
  BACKGROUND_REFRESH_MS,
  VISIBLE_REFRESH_MS,
} from '../../src/main/agent-overview/refresh-pace';
import { JsonFile } from '../../src/main/storage/json-file';
import { ManualTime } from './support/manual-time';
import { createTestLogger } from './support/memory-log-sink';
import { createTempDir, type TempDir } from './support/temp-dir';

const RUN: AgentRun = {
  source: 'hermes',
  id: 'work/s-1',
  title: 'Otázka',
  state: 'needsMe',
  project: 'work',
  machine: null,
  url: null,
  updatedAt: '2026-12-29T10:00:00.000Z',
  detail: null,
  work: null,
  ...NO_RUN_FACTS,
};

class CountingSource implements AgentSource {
  reads = 0;
  runs: AgentRun[] = [];
  error: Error | null = null;

  constructor(readonly kind: AgentSource['kind']) {}

  held: Promise<void> | null = null;

  async read() {
    this.reads += 1;
    await this.held;
    return this.error === null
      ? { runs: this.runs, detail: null }
      : Promise.reject<AgentSourceReading>(this.error);
  }
}

describe('AgentOverviewService', () => {
  let dir: TempDir;
  let time: ManualTime;
  let settings: DeviceSettingsStore;
  let service: AgentOverviewService;
  let paperclip: CountingSource;
  let hermes: CountingSource;
  let events: AgentOverviewEvent[];

  const hide = async (...hiddenSources: SourceKey[]) => {
    await settings.update({ hiddenSources });
    await service.snapshot();
    await time.advance(0);
  };

  beforeEach(async () => {
    dir = await createTempDir();
    time = new ManualTime();
    settings = new DeviceSettingsStore(
      new JsonFile(dir.file('device-settings.json'), DeviceSettingsSchema),
    );
    paperclip = new CountingSource('paperclip');
    hermes = new CountingSource('hermes');
    service = new AgentOverviewService({
      deviceSettings: settings,
      loadSources: () => Promise.resolve([paperclip, hermes]),
      collector: new AgentSourceCollector({ now: () => time.now() }),
      now: () => time.now(),
      timers: time,
      logger: createTestLogger().logger,
    });
    events = [];
    service.changes.subscribe((event) => events.push(event));
    await settings.update({ hiddenSources: [...AGENT_SOURCE_KEYS] });
    await service.start();
  });

  afterEach(async () => {
    await service.stop();
    await dir.remove();
  });

  it('does nothing while every agent source is hidden', async () => {
    service.show();
    await time.advance(BACKGROUND_REFRESH_MS * 2);
    expect(await service.refresh()).toEqual([]);
    expect(await service.snapshot()).toEqual([]);
    expect([paperclip.reads, time.pendingCount, events.length]).toEqual([0, 0, 0]);
  });

  it('refreshes slowly in the background and quickly while the screen is open', async () => {
    await hide();
    expect(paperclip.reads).toBe(1);
    await time.advance(BACKGROUND_REFRESH_MS - 1);
    expect(paperclip.reads).toBe(1);
    await time.advance(1);
    expect(paperclip.reads).toBe(2);

    const leave = service.show();
    await time.advance(0);
    expect(paperclip.reads).toBe(3);
    await time.advance(VISIBLE_REFRESH_MS * 2);
    expect(paperclip.reads).toBe(5);

    leave();
    leave();
    await time.advance(BACKGROUND_REFRESH_MS - 1);
    expect(paperclip.reads).toBe(5);
  });

  it('reads one source again after a write, also while it is being read', async () => {
    await hide();
    let release = (): void => undefined;
    paperclip.held = new Promise((resolve) => {
      release = resolve;
    });
    const before = service.refresh();
    const after = service.refreshSource('paperclip');
    await time.advance(0);
    expect(paperclip.reads).toBe(2);
    release();
    await Promise.all([before, after]);

    expect([paperclip.reads, hermes.reads]).toEqual([3, 2]);
  });

  it('stops polling and clears the list once every agent source is hidden', async () => {
    await hide();
    expect(await service.snapshot()).toHaveLength(2);
    events.length = 0;
    await hide(...AGENT_SOURCE_KEYS);
    expect(events).toEqual([
      { type: 'source.removed', source: 'hermes' },
      { type: 'source.removed', source: 'paperclip' },
    ]);
    expect(await service.snapshot()).toEqual([]);
    expect(time.pendingCount).toBe(0);
  });

  it('polls and lists only the visible sources', async () => {
    await hide('hermes');
    await time.advance(BACKGROUND_REFRESH_MS);
    expect([paperclip.reads, hermes.reads]).toEqual([2, 0]);
    expect(await service.snapshot()).toMatchObject([{ source: 'paperclip' }]);

    await hide('paperclip');
    await time.advance(BACKGROUND_REFRESH_MS);
    expect([paperclip.reads, hermes.reads]).toEqual([2, 2]);
    expect(await service.snapshot()).toMatchObject([{ source: 'hermes' }]);
  });

  it('keeps its schedule when a source outside the overview is hidden', async () => {
    await hide();
    await hide('slack', 'mail');
    expect(paperclip.reads).toBe(1);
  });

  it('reports a failing source next to a healthy one', async () => {
    hermes.error = new AgentSourceError('offline', 'Hermes nebeží.');
    await hide();
    expect(await service.refresh()).toMatchObject([
      { source: 'hermes', status: 'offline', detail: 'Hermes nebeží.' },
      { source: 'paperclip', status: 'ok' },
    ]);
  });

  it('shares one read between simultaneous refreshes', async () => {
    await hide();
    await Promise.all([service.refresh(), service.refresh()]);
    expect(paperclip.reads).toBe(2);
  });

  it('neither reads nor shows a hidden source and leaves the others alone', async () => {
    await hide();
    events.length = 0;
    await hide('paperclip');
    expect(events).toEqual([{ type: 'source.removed', source: 'paperclip' }]);
    expect(hermes.reads).toBe(1);

    await time.advance(BACKGROUND_REFRESH_MS);
    expect([paperclip.reads, hermes.reads]).toEqual([1, 2]);
    expect(await service.refresh()).toMatchObject([{ source: 'hermes' }]);

    await hide();
    expect(paperclip.reads).toBe(2);
    expect(await service.snapshot()).toMatchObject([{ source: 'hermes' }, { source: 'paperclip' }]);
  });

  it('keeps the last known runs of an unreachable source with the time they were read', async () => {
    hermes.runs = [RUN];
    await hide();
    const readAt = new Date(time.now()).toISOString();
    hermes.error = new AgentSourceError('offline', 'Hermes nebeží.');
    await time.advance(BACKGROUND_REFRESH_MS);

    expect(await service.snapshot()).toMatchObject([
      {
        source: 'hermes',
        status: 'offline',
        runs: [{ ...RUN, outdatedSince: readAt }],
        checkedAt: readAt,
      },
      { source: 'paperclip', status: 'ok' },
    ]);

    hermes.error = null;
    hermes.runs = [];
    expect(await service.refresh()).toMatchObject([
      { source: 'hermes', status: 'ok', runs: [] },
      { source: 'paperclip' },
    ]);
  });

  it('drops finished runs after 48 hours and failed ones after 14 days while offline', async () => {
    const updatedAt = new Date(time.now()).toISOString();
    const hours = (count: number) => time.advance(count * 60 * 60_000);
    const states = async () =>
      (await service.refresh()).flatMap(({ runs }) => runs.map(({ state }) => state));
    hermes.runs = (['needsMe', 'failed', 'done'] as const).map((state) => ({
      ...RUN,
      id: state,
      state,
      updatedAt,
    }));
    await hide();
    hermes.error = new AgentSourceError('offline', 'Hermes nebeží.');

    expect(await states()).toEqual(['needsMe', 'failed', 'done']);
    await hours(49);
    expect(await states()).toEqual(['needsMe', 'failed']);
    await hours(14 * 24);
    expect(await states()).toEqual(['needsMe']);
  });

  it('forgets the runs of a source whose setup changed', async () => {
    hermes.runs = [RUN];
    await hide();
    hermes.error = new AgentSourceError('signInRequired', 'Prihlás sa.');
    await service.reload('hermes');
    await time.advance(0);

    expect(await service.snapshot()).toMatchObject([
      { source: 'hermes', status: 'signInRequired', runs: [] },
      { source: 'paperclip', status: 'ok' },
    ]);
    expect(paperclip.reads).toBe(1);
  });
});
