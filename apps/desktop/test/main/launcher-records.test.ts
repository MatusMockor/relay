import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { LaunchOutcome, LaunchRecord } from '@relay/agent-launch';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  JsonLaunchRecords,
  LaunchRecordsSchema,
} from '../../src/main/launcher/persistence/json-launch-records';
import { JsonFile } from '../../src/main/storage/json-file';

const UNCERTAIN: LaunchOutcome = { status: 'failed', reason: 'uncertain', detail: 'neisté' };
const STARTED: LaunchOutcome = {
  status: 'started',
  environmentId: 'env-1',
  threadId: 'thread-1',
  url: 'https://app.t3.codes/env-1/thread-1',
};
const LIMIT = 200;
const START = Date.parse('2026-12-29T10:00:00.000Z');

const recordAt = (
  index: number,
  outcome: LaunchOutcome,
  sourceFingerprint = `source-${String(index)}`,
): LaunchRecord => ({
  requestKey: `key-${String(index)}`,
  sourceFingerprint,
  container: {
    kind: 'slack',
    workspaceId: null,
    containerId: 'C1',
    name: null,
    url: null,
  },
  choice: {
    environmentId: 'env-1',
    projectId: 'project-1',
    folderPath: null,
    instanceId: 'codex',
    model: 'gpt-5',
    action: 'check',
  },
  remember: true,
  outcome,
  isFollowUpPending: false,
  createdAt: new Date(START + index * 1000).toISOString(),
});

let directory: string;
let path: string;

const openRecords = () => new JsonLaunchRecords(new JsonFile(path, LaunchRecordsSchema));

const fill = async (records: JsonLaunchRecords, from: number): Promise<void> => {
  for (let index = from; index < from + LIMIT; index += 1) {
    await records.save(recordAt(index, STARTED));
  }
};

beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), 'relay-launch-records-'));
  path = join(directory, 'launcher-records.json');
});

afterEach(async () => {
  await rm(directory, { recursive: true, force: true });
});

describe('JsonLaunchRecords', () => {
  it('drops finished launches first and keeps an unsettled one', async () => {
    const records = openRecords();
    await records.save(recordAt(0, UNCERTAIN));
    await records.save(recordAt(1, STARTED));
    await fill(records, 2);

    const reopened = openRecords();
    expect(await reopened.findBySource('source-0')).toEqual([recordAt(0, UNCERTAIN)]);
    expect(await reopened.find('key-1')).toBeNull();
    expect(await reopened.find(`key-${String(LIMIT + 1)}`)).not.toBeNull();
  });

  it('keeps a started launch until its follow-up is done', async () => {
    const records = openRecords();
    const pending = { ...recordAt(0, STARTED), isFollowUpPending: true };
    await records.save(pending);
    await fill(records, 1);
    expect(await openRecords().find('key-0')).toEqual(pending);

    await records.save({ ...pending, isFollowUpPending: false });
    await fill(records, LIMIT + 1);

    expect(await openRecords().find('key-0')).toBeNull();
  });

  it('lets go of an uncertain launch once a later one of the same source started', async () => {
    const records = openRecords();
    await records.save(recordAt(0, UNCERTAIN, 'same'));
    await records.save(recordAt(1, STARTED, 'same'));
    await fill(records, 2);

    expect(await openRecords().findBySource('same')).toEqual([]);
  });

  it('reads records written before the source and the remembering were stored', async () => {
    const { sourceFingerprint, remember, isFollowUpPending, ...older } = recordAt(
      0,
      STARTED,
      'older',
    );
    await writeFile(path, JSON.stringify({ version: 1, records: [older] }));
    const records = openRecords();
    await records.save(recordAt(1, STARTED));

    expect(await records.find('key-0')).toMatchObject({
      outcome: STARTED,
      remember: !remember,
      isFollowUpPending,
    });
    expect(await records.findBySource(sourceFingerprint)).toEqual([]);
    expect(await records.findBySource('source-1')).toHaveLength(1);
  });
});
