import { type SlackStub, startSlackStub } from '@relay/config/test-infra';
import type { LaunchOutcome, LaunchRecord } from '@relay/agent-launch';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { resolveLocalPaths } from '../../src/main/composition/local-paths';
import {
  LaunchPreferencesSchema,
  type LaunchPreferences,
} from '../../src/main/launcher/persistence/json-launch-preferences';
import {
  LaunchRecordsSchema,
  type LaunchRecords,
} from '../../src/main/launcher/persistence/json-launch-records';
import { SQLITE_MIGRATIONS_FOLDER } from '@relay/store-sqlite';
import { choiceOf } from './support/launcher-harness';
import { type LocalRuntimeHarness, startLocalRuntime } from './support/local-runtime-harness';
import { slackStubProviders } from './support/stub-slack';
import { createTempDir, type TempDir } from './support/temp-dir';

const HOUR_MS = 60 * 60 * 1000;
const UNCERTAIN: LaunchOutcome = { status: 'failed', reason: 'uncertain', detail: '' };
const STARTED: LaunchOutcome = {
  status: 'started',
  environmentId: 'env-local',
  threadId: 'thread-1',
  url: 'https://app.t3.codes/thread-1',
};

let dir: TempDir;
let slack: SlackStub;
let harness: LocalRuntimeHarness;
let directory: string;

const recordOf = (
  requestKey: string,
  containerId: string,
  outcome: LaunchOutcome,
  hoursAgo: number,
): LaunchRecord => ({
  requestKey,
  sourceFingerprint: requestKey,
  container: {
    kind: containerId.startsWith('slack_') ? 'slack' : 'mail',
    workspaceId: null,
    containerId,
    name: null,
    url: null,
  },
  choice: choiceOf(),
  remember: false,
  outcome,
  isFollowUpPending: false,
  createdAt: new Date(Date.now() - hoursAgo * HOUR_MS).toISOString(),
});

const stored = async (name: string): Promise<unknown> =>
  JSON.parse(await readFile(join(directory, name), 'utf8'));

beforeEach(async () => {
  dir = await createTempDir();
  directory = resolveLocalPaths(dir.path, SQLITE_MIGRATIONS_FOLDER).userData;
  await mkdir(directory, { recursive: true });
  slack = await startSlackStub();
  harness = startLocalRuntime(dir, { chatProviders: slackStubProviders(slack) });
  await harness.runtime.start();
  await harness.bridge.invoke('settings.device.set', { mode: 'local', features: { chat: true } });
});

afterEach(async () => {
  await harness.close();
  await slack.close();
  await dir.remove();
});

it('forgets the choices and launches of a disconnected Slack except fresh unsettled ones', async () => {
  await harness.bridge.invoke('local.chat.connections.connect', {
    provider: 'slack',
    userToken: slack.self.userToken,
    appToken: slack.self.appToken,
  });
  const [connection] = await harness.runtime.chat.runtime.services.connections.list();
  const own = `${connection?.id ?? 'missing'}:C1`;
  const other = `${connection?.id ?? 'missing'}2:C1`;
  const records: LaunchRecords = {
    version: 1,
    records: [
      recordOf('started', own, STARTED, 1),
      recordOf('fresh', own, UNCERTAIN, 23),
      recordOf('old', own, UNCERTAIN, 25),
      recordOf('other', other, STARTED, 1),
      recordOf('mail', 'thr_1', STARTED, 1),
    ],
  };
  const preferences: LaunchPreferences = {
    version: 1,
    lastUsed: choiceOf(),
    lastUsedAt: null,
    defaultModel: { instanceId: 'agent-1', driverKind: 'agent', model: 'model-1' },
    remembered: [
      { kind: 'slack', containerId: own, choice: choiceOf(), chosenAt: null },
      { kind: 'slack', containerId: other, choice: choiceOf(), chosenAt: null },
      { kind: 'mail', containerId: 'eva@klient.test', choice: choiceOf(), chosenAt: null },
    ],
  };
  await writeFile(join(directory, 'launcher-records.json'), JSON.stringify(records));
  await writeFile(join(directory, 'launcher-preferences.json'), JSON.stringify(preferences));

  const result = await harness.bridge.invoke('local.chat.connections.disconnect', {
    id: connection?.id ?? 'missing',
  });

  const left = LaunchRecordsSchema.parse(await stored('launcher-records.json'));
  const kept = LaunchPreferencesSchema.parse(await stored('launcher-preferences.json'));
  expect(result).toMatchObject({ ok: true });
  expect(await harness.runtime.chat.runtime.services.connections.list()).toEqual([]);
  expect(left.records.map(({ requestKey }) => requestKey)).toEqual(['fresh', 'other', 'mail']);
  expect(kept.lastUsed).toEqual(choiceOf());
  expect(kept.defaultModel).toEqual(preferences.defaultModel);
  expect(kept.remembered.map(({ containerId }) => containerId)).toEqual([other, 'eva@klient.test']);
});
