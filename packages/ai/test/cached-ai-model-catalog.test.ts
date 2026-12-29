import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createCliModelCatalog } from '../src/models/create-cli-model-catalog';
import { createCliRunnerRegistry } from '../src/registry/create-cli-runner-registry';
import { aiRequest, collect, stubDetector } from './support/ai-request';
import {
  CLAUDE_MODELS,
  codexModel,
  ManualClock,
  MemoryModelCatalogRepository,
} from './support/model-listings';
import { createStubBin, type StubBin } from './support/stub-cli';

const HOUR_MS = 60 * 60_000;
const NEWER_CLAUDE = [{ value: 'nova', displayName: 'Nova 1' }];

describe('CachedAiModelCatalog', () => {
  let bin: StubBin;
  let clock: ManualClock;
  let repository: MemoryModelCatalogRepository;

  beforeEach(async () => {
    bin = await createStubBin();
    clock = new ManualClock();
    repository = new MemoryModelCatalogRepository();
  });

  afterEach(async () => {
    await bin.dispose();
  });

  const catalogOf = () =>
    createCliModelCatalog({ detector: stubDetector(bin.dir), clock, repository });

  const idsOf = async (list: ReturnType<ReturnType<typeof catalogOf>['list']>) =>
    (await list).map((entry) => [entry.runner, entry.models.map((model) => model.id)]);

  it('lists every tool once and answers the next calls from memory', async () => {
    await bin.install('claude', { listing: { models: CLAUDE_MODELS } });
    await bin.install('codex', { listing: { pages: [[codexModel('gpt-9-astra')]] } });
    const catalog = catalogOf();
    const expected = [
      ['claude', ['opus', 'haiku', 'claude-haiku-4']],
      ['codex', ['gpt-9-astra']],
    ];

    expect(await Promise.all([idsOf(catalog.list()), idsOf(catalog.list())])).toEqual([
      expected,
      expected,
    ]);
    expect(await idsOf(catalog.list())).toEqual(expected);

    expect(await bin.listings('claude')).toHaveLength(1);
    expect(await bin.listings('codex')).toHaveLength(1);
  });

  it('reports a missing tool with an empty list', async () => {
    await bin.install('claude', { listing: { models: CLAUDE_MODELS } });

    expect((await catalogOf().list())[1]).toEqual({
      runner: 'codex',
      models: [],
      refreshedAt: null,
    });
  });

  it('answers at once with the stored list and refreshes it behind the scenes', async () => {
    await bin.install('claude', { listing: { models: CLAUDE_MODELS } });
    await catalogOf().list();
    await bin.install('claude', { listing: { models: NEWER_CLAUDE } });
    clock.advance(2 * HOUR_MS);
    const catalog = catalogOf();

    expect((await idsOf(catalog.list()))[0]).toEqual([
      'claude',
      ['opus', 'haiku', 'claude-haiku-4'],
    ]);
    await expect
      .poll(async () => (await idsOf(catalog.list()))[0], { timeout: 5_000 })
      .toEqual(['claude', ['nova']]);
    expect(repository.entries[0]?.models.map((model) => model.id)).toEqual(['nova']);
  });

  it('keeps the last known list when a refresh fails', async () => {
    await bin.install('claude', { listing: { models: CLAUDE_MODELS } });
    const catalog = catalogOf();
    const before = await catalog.list();
    clock.advance(1_000);
    await bin.install('claude', { listing: { fails: true } });

    expect(await catalog.refresh()).toEqual(before);
    await bin.install('claude', { listing: { models: NEWER_CLAUDE } });
    expect((await idsOf(catalog.refresh()))[0]).toEqual(['claude', ['nova']]);
  });

  describe('a run with a chosen model', () => {
    const run = (model: string | null) =>
      collect(
        createCliRunnerRegistry({
          location: 'local',
          detector: stubDetector(bin.dir),
          modelAvailability: catalogOf(),
        })
          .get('claude')
          ?.run(
            aiRequest({ kind: 'rewrite', text: 'a', instruction: 'b', draftId: null }, { model }),
          ) ?? (async function* () {})(),
      );

    it('reports a model the tool no longer offers and never starts the tool', async () => {
      await bin.install('claude', { listing: { models: CLAUDE_MODELS } });

      expect(await run('claude-retired-1')).toEqual([
        {
          type: 'failed',
          code: 'process_failed',
          message: 'Model „claude-retired-1“ už Claude Code neponúka. Vyber iný model.',
        },
      ]);
      expect(await bin.calls('claude')).toEqual([]);
    });

    it('checks again before refusing a model missing from an older list', async () => {
      await bin.install('claude', { listing: { models: CLAUDE_MODELS } });
      await catalogOf().list();
      clock.advance(5 * 60_000);
      await bin.install('claude', { listing: { models: NEWER_CLAUDE } });

      await run('nova');

      expect((await bin.calls('claude'))[0]?.args).toContain('nova');
    });

    it('runs the dated model behind an alias and the automatic model', async () => {
      await bin.install('claude', { listing: { models: CLAUDE_MODELS } });

      await run('claude-haiku-9');
      await run(null);

      const [dated, automatic] = await bin.calls('claude');
      expect(dated?.args).toContain('claude-haiku-9');
      expect(automatic?.args).not.toContain('--model');
    });

    it('leaves the model to the tool when the list cannot be read', async () => {
      await bin.install('claude', { listing: { fails: true } });

      await run('claude-unknown');

      expect((await bin.calls('claude'))[0]?.args).toContain('claude-unknown');
    });

    it('does not ask a failing tool for its list before every run', async () => {
      await bin.install('claude', { listing: { fails: true } });
      const catalog = catalogOf();

      expect(await catalog.offers('claude', 'claude-unknown')).toBe(true);
      expect(await catalog.offers('claude', 'claude-unknown')).toBe(true);
      expect(await bin.listings('claude')).toHaveLength(1);

      clock.advance(2 * 60_000);
      expect(await catalog.offers('claude', 'claude-unknown')).toBe(true);
      expect(await bin.listings('claude')).toHaveLength(2);
    });
  });
});
