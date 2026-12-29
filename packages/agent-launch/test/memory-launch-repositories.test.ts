import { describe, expect, it } from 'vitest';
import type { LaunchChoice, LaunchRecord } from '../src';
import { MemoryLaunchPreferenceRepository, MemoryLaunchRecordRepository } from './support';

const choice: LaunchChoice = {
  environmentId: 'env-1',
  projectId: 'project-1',
  folderPath: null,
  instanceId: 'agent-1',
  model: 'model-1',
  action: 'check',
};

const record: LaunchRecord = {
  requestKey: 'key-1',
  sourceFingerprint: 'source-1',
  container: {
    kind: 'discord',
    workspaceId: null,
    containerId: 'channel-1',
    name: null,
    url: null,
  },
  choice,
  remember: false,
  outcome: { status: 'failed', reason: 'uncertain', detail: 'reply lost' },
  isFollowUpPending: false,
  createdAt: '2026-12-29T10:00:00.000Z',
};

const EARLIER = '2026-12-29T10:00:00.000Z';
const LATER = '2026-12-29T10:01:00.000Z';

describe('MemoryLaunchRecordRepository', () => {
  it('returns null for an unknown key and the latest record for a saved one', async () => {
    const records = new MemoryLaunchRecordRepository();
    expect(await records.find('key-1')).toBeNull();

    await records.save(record);
    const started: LaunchRecord = {
      ...record,
      outcome: {
        status: 'started',
        environmentId: 'env-1',
        threadId: 't-1',
        url: 'https://x.test',
      },
    };
    await records.save(started);

    expect(await records.find('key-1')).toEqual(started);
  });

  it('lists every record of a source', async () => {
    const records = new MemoryLaunchRecordRepository();
    const second = { ...record, requestKey: 'key-2' };
    await records.save(record);
    await records.save(second);
    await records.save({ ...record, requestKey: 'key-3', sourceFingerprint: 'source-2' });

    expect(await records.findBySource('source-1')).toEqual([record, second]);
    expect(await records.findBySource('source-3')).toEqual([]);
  });

  it('keeps stored records apart from the objects callers hold', async () => {
    const records = new MemoryLaunchRecordRepository();
    const mutable = structuredClone(record);
    await records.save(mutable);
    mutable.choice.projectId = 'changed';

    expect(await records.find('key-1')).toEqual(record);
  });
});

describe('MemoryLaunchPreferenceRepository', () => {
  it('remembers a choice per source kind and container', async () => {
    const preferences = new MemoryLaunchPreferenceRepository();
    await preferences.remember('discord', 'channel-1', choice, EARLIER);

    expect(await preferences.forContainer('discord', 'channel-1')).toEqual(choice);
    expect(await preferences.forContainer('slack', 'channel-1')).toBeNull();
    expect(await preferences.forContainer('discord', 'channel-2')).toBeNull();
  });

  it('keeps the last used choice independent from remembered ones', async () => {
    const preferences = new MemoryLaunchPreferenceRepository();
    await preferences.remember('discord', 'channel-1', choice, EARLIER);
    expect(await preferences.lastUsed()).toBeNull();

    const fix: LaunchChoice = { ...choice, action: 'fix' };
    await preferences.saveLastUsed(fix, EARLIER);

    expect(await preferences.lastUsed()).toEqual(fix);
    expect(await preferences.forContainer('discord', 'channel-1')).toEqual(choice);
  });

  it('does not replace a newer choice with an older one', async () => {
    const preferences = new MemoryLaunchPreferenceRepository();
    const fix: LaunchChoice = { ...choice, action: 'fix' };
    await preferences.remember('discord', 'channel-1', choice, LATER);
    await preferences.saveLastUsed(choice, LATER);

    await preferences.remember('discord', 'channel-1', fix, EARLIER);
    await preferences.saveLastUsed(fix, EARLIER);
    expect(await preferences.forContainer('discord', 'channel-1')).toEqual(choice);
    expect(await preferences.lastUsed()).toEqual(choice);

    await preferences.remember('discord', 'channel-1', fix, LATER);
    await preferences.saveLastUsed(fix, LATER);
    expect(await preferences.forContainer('discord', 'channel-1')).toEqual(fix);
    expect(await preferences.lastUsed()).toEqual(fix);
  });
});
