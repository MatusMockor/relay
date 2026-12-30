import { type AiModelSelection, UserSettingsSchema } from '@relay/shared/domain';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createCliModelCatalog } from '../src/models/create-cli-model-catalog';
import { createCliRunnerRegistry } from '../src/registry/create-cli-runner-registry';
import { claudeNotLoggedIn, claudePlainAnswer } from './fixtures/claude-streams';
import { codexToolThenAnswer } from './fixtures/codex-streams';
import { aiRequest, collect, stubDetector } from './support/ai-request';
import { CLAUDE_MODELS, codexModel, ManualClock } from './support/model-listings';
import { createStubBin, type StubBin, type StubResponse } from './support/stub-cli';

const ANSWER = '{"text":"Hotovo."}';
const REWRITE = { kind: 'rewrite', text: 'a', instruction: 'b', draftId: null } as const;
const REJECTED: StubResponse = { lines: [], exitCode: 1, stderr: 'API Error: 404 model not found' };
const ACCEPTED = {
  claude: { lines: claudePlainAnswer(ANSWER) },
  codex: { lines: codexToolThenAnswer(ANSWER) },
} as const;
const LISTINGS = {
  claude: { models: CLAUDE_MODELS },
  codex: { pages: [[codexModel('gpt-9-astra')]] },
} as const;
const TOOL_NAMES = { claude: 'Claude Code', codex: 'Codex' } as const;

const SAVED_BY_0_1_39 = [
  ['claude', 'claude-opus-5-5'],
  ['claude', 'claude-sonnet-5-5'],
  ['claude', 'claude-haiku-5-5'],
  ['codex', 'gpt-6.1-sol'],
  ['codex', 'gpt-6-astra'],
  ['codex', 'gpt-6-luna'],
] as const;

const storedSettings = (runner: string, model: string) =>
  UserSettingsSchema.parse({
    notifications: 'off',
    density: 'normal',
    ai: {
      location: 'local',
      defaultModel: { runner, model, effort: null },
      backgroundModel: { runner, model, effort: 'low' },
      features: { oneLiners: true, summaries: true, replySuggestions: true, jiraTriage: true },
    },
  }).ai;

describe('a run with a model missing from the list', () => {
  let bin: StubBin;

  beforeEach(async () => {
    bin = await createStubBin();
  });

  afterEach(async () => {
    await bin.dispose();
  });

  const install = (runner: 'claude' | 'codex', response: StubResponse) =>
    bin.install(runner, { listing: LISTINGS[runner], responses: [response] });

  const startRunners = async (listed = true) => {
    const detector = stubDetector(bin.dir);
    const catalog = createCliModelCatalog({ detector, clock: new ManualClock() });
    await (listed ? catalog.list() : Promise.resolve([]));
    const registry = createCliRunnerRegistry({
      location: 'local',
      detector,
      modelAvailability: catalog,
    });
    return ({ runner, model, effort }: AiModelSelection) =>
      collect(
        registry.get(runner)?.run(aiRequest(REWRITE, { runner, model, effort })) ??
          (async function* () {})(),
      );
  };

  it.each(SAVED_BY_0_1_39)(
    'runs %s %s saved by 0.1.39 with exactly that id',
    async (runner, id) => {
      await install(runner, ACCEPTED[runner]);
      const run = await startRunners();
      const saved = storedSettings(runner, id);

      for (const selection of [saved.defaultModel, saved.backgroundModel]) {
        expect((await run(selection)).at(-1)).toMatchObject({ type: 'completed' });
      }

      const used = (await bin.calls(runner)).map(({ args }) => args[args.indexOf('--model') + 1]);
      expect(used).toEqual([id, id]);
      expect(await bin.listings(runner)).toHaveLength(1);
    },
  );

  it.each(SAVED_BY_0_1_39)('explains and quotes the CLI when %s rejects %s', async (runner, id) => {
    await install(runner, REJECTED);
    const run = await startRunners();

    expect((await run(storedSettings(runner, id).defaultModel)).at(-1)).toEqual({
      type: 'failed',
      code: 'process_failed',
      message: `Model „${id}“ nie je v zozname ${TOOL_NAMES[runner]} a nepodarilo sa ho spustiť. API Error: 404 model not found`,
    });
    expect(await bin.calls(runner)).toHaveLength(1);
    expect(await bin.listings(runner)).toHaveLength(1);
  });

  const claudeModel = (model: string | null): AiModelSelection => ({
    runner: 'claude',
    model,
    effort: null,
  });

  it.each(['Usage limit reached, resets at 5pm', 'API Error: Connection error.'])(
    'does not hide that the real cause was "%s"',
    async (stderr) => {
      await install('claude', { lines: [], exitCode: 1, stderr });
      const run = await startRunners();

      const last = (await run(claudeModel('claude-opus-5-5'))).at(-1);

      expect(last).toMatchObject({ type: 'failed', code: 'process_failed' });
      expect(last?.type === 'failed' ? last.message : '').toContain(stderr);
    },
  );

  it('shortens a long error of the CLI together with the explanation', async () => {
    await install('claude', { lines: [], exitCode: 1, stderr: 'x'.repeat(5_000) });
    const run = await startRunners();

    const last = (await run(claudeModel('claude-opus-5-5'))).at(-1);
    const message = last?.type === 'failed' ? last.message : '';

    expect(message).toHaveLength(2_000);
    expect(message.startsWith('Model „claude-opus-5-5“ nie je v zozname')).toBe(true);
  });

  it.each(['haiku', 'claude-haiku-9', null])(
    'keeps the error of the CLI for the listed model %s',
    async (model) => {
      await install('claude', REJECTED);
      const run = await startRunners();

      expect((await run(claudeModel(model))).at(-1)).toMatchObject({
        code: 'process_failed',
        message: 'API Error: 404 model not found',
      });
    },
  );

  it('keeps the error of the CLI and lists nothing while no list is known', async () => {
    await install('claude', REJECTED);
    const run = await startRunners(false);

    expect((await run(claudeModel('claude-opus-5-5'))).at(-1)).toMatchObject({
      message: 'API Error: 404 model not found',
    });
    expect(await bin.listings('claude')).toHaveLength(0);
  });

  it('keeps the message of a failed sign-in', async () => {
    await install('claude', { lines: claudeNotLoggedIn(), exitCode: 1 });
    const run = await startRunners();

    const last = (await run(claudeModel('claude-opus-5-5'))).at(-1);

    expect(last).toMatchObject({ type: 'failed', code: 'not_authenticated' });
    expect(last?.type === 'failed' ? last.message : '').toContain('Not logged in');
  });
});
