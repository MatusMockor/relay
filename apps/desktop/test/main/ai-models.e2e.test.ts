import { CliDetector, CliLocator } from '@relay/ai';
import type { AiRunnerModels } from '@relay/shared/domain';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { type LocalRuntimeHarness, startLocalRuntime } from './support/local-runtime-harness';
import { runAi } from './support/run-ai';
import { installStubClaude, type StubClaude } from './support/stub-claude';
import { createTempDir, type TempDir } from './support/temp-dir';

const REWRITE = { kind: 'rewrite', text: 'ahoj', instruction: 'formálne', draftId: null } as const;

describe('live AI models on this computer', () => {
  let dir: TempDir;
  let claude: StubClaude;
  let harness: LocalRuntimeHarness;

  const start = () =>
    startLocalRuntime(dir, {
      aiDetector: new CliDetector({
        locator: new CliLocator({ pathEnv: claude.dir, extraDirs: [] }),
      }),
    });

  const claudeIds = (catalog: readonly AiRunnerModels[]) =>
    catalog.find((entry) => entry.runner === 'claude')?.models.map((model) => model.id);

  const listed = async () => {
    const result = await harness.bridge.invoke('ai.listModels');
    expect(result.ok).toBe(true);
    return result.ok ? claudeIds(result.data) : undefined;
  };

  beforeEach(async () => {
    dir = await createTempDir();
    claude = await installStubClaude();
    harness = start();
  });

  afterEach(async () => {
    await harness.close();
    await claude.dispose();
    await dir.remove();
  });

  it('keeps the last known list for the next start, even without the tool', async () => {
    expect(await listed()).toEqual(['opus', 'haiku']);
    await harness.close();
    await claude.uninstall();
    harness = start();

    expect(await listed()).toEqual(['opus', 'haiku']);
    const refreshed = await harness.bridge.invoke('ai.refreshModels');
    expect(refreshed.ok && claudeIds(refreshed.data)).toEqual(['opus', 'haiku']);
    expect(await claude.listings()).toBe(1);
  });

  it('runs the background alias and reports a retired model in Slovak', async () => {
    const retired = await runAi(harness.bridge, {
      input: REWRITE,
      runner: 'claude',
      model: 'claude-retired-1',
    });
    expect(retired.events.at(-1)).toEqual({
      type: 'failed',
      code: 'process_failed',
      message: 'Model „claude-retired-1“ už Claude Code neponúka. Vyber iný model.',
    });
    expect(await claude.calls()).toEqual([]);

    await runAi(harness.bridge, { input: REWRITE, runner: 'claude', model: 'haiku' });

    const [call] = await claude.calls();
    expect(call?.args[call.args.indexOf('--model') + 1]).toBe('haiku');
  });
});
