import { writeFile } from 'node:fs/promises';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  JsonLaunchPreferences,
  LaunchPreferencesSchema,
} from '../../src/main/launcher/persistence/json-launch-preferences';
import { JsonFile } from '../../src/main/storage/json-file';
import { choiceOf } from './support/launcher-harness';
import { createTempDir, type TempDir } from './support/temp-dir';

const EARLIER = '2026-12-29T10:00:00.000Z';
const LATER = '2026-12-29T10:01:00.000Z';
const check = choiceOf();
const fix = choiceOf({ action: 'fix' });

let dir: TempDir;

const openPreferences = () =>
  new JsonLaunchPreferences(
    new JsonFile(dir.file('launcher-preferences.json'), LaunchPreferencesSchema),
  );

beforeEach(async () => {
  dir = await createTempDir();
});

afterEach(() => dir.remove());

describe('JsonLaunchPreferences', () => {
  it('does not replace a newer choice with an older one, also after a restart', async () => {
    const written = openPreferences();
    await written.remember('slack', 'C1', check, LATER);
    await written.saveLastUsed(check, LATER);

    const preferences = openPreferences();
    await preferences.remember('slack', 'C1', fix, EARLIER);
    await preferences.saveLastUsed(fix, EARLIER);
    expect(await preferences.forContainer('slack', 'C1')).toEqual(check);
    expect(await preferences.lastUsed()).toEqual(check);

    await preferences.remember('slack', 'C1', fix, LATER);
    await preferences.saveLastUsed(fix, LATER);
    expect(await preferences.forContainer('slack', 'C1')).toEqual(fix);
    expect(await preferences.lastUsed()).toEqual(fix);
  });

  it('keeps the default model beside the choices, also after a restart', async () => {
    const model = { instanceId: 'agent-1', driverKind: 'agent', model: 'model-2' };
    const written = openPreferences();
    await written.saveLastUsed(check, EARLIER);
    await written.save(model);
    await written.saveLastUsed(fix, LATER);

    const preferences = openPreferences();

    expect(await preferences.find()).toEqual(model);
    expect(await preferences.lastUsed()).toEqual(fix);
  });

  it('reads choices written before projects had folders', async () => {
    const { folderPath: _folderPath, ...choice } = check;
    const older = {
      version: 1,
      lastUsed: choice,
      lastUsedAt: EARLIER,
      remembered: [{ kind: 'slack', containerId: 'C1', choice, chosenAt: EARLIER }],
    };
    await writeFile(dir.file('launcher-preferences.json'), JSON.stringify(older));
    const preferences = openPreferences();

    expect(await preferences.lastUsed()).toEqual({ ...choice, folderPath: null });
    expect(await preferences.forContainer('slack', 'C1')).toEqual({ ...choice, folderPath: null });
  });

  it('reads choices written before their time was stored and lets a new one replace them', async () => {
    const older = {
      version: 1,
      lastUsed: check,
      remembered: [{ kind: 'slack', containerId: 'C1', choice: check }],
    };
    await writeFile(dir.file('launcher-preferences.json'), JSON.stringify(older));
    const preferences = openPreferences();
    expect(await preferences.lastUsed()).toEqual(check);
    expect(await preferences.find()).toBeNull();
    expect(await preferences.forContainer('slack', 'C1')).toEqual(check);

    await preferences.remember('slack', 'C1', fix, EARLIER);
    await preferences.saveLastUsed(fix, EARLIER);

    expect(await preferences.lastUsed()).toEqual(fix);
    expect(await preferences.forContainer('slack', 'C1')).toEqual(fix);
  });
});
