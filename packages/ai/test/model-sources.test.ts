import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ClaudeModelSource } from '../src/models/claude-model-source';
import { CodexModelSource } from '../src/models/codex-model-source';
import { CLAUDE_MODELS, codexModel } from './support/model-listings';
import { createStubBin, type StubBin } from './support/stub-cli';

describe('CLI model sources', () => {
  let bin: StubBin;

  beforeEach(async () => {
    bin = await createStubBin();
  });

  afterEach(async () => {
    await bin.dispose();
  });

  it('reads the Claude models, marks the automatic one and skips what it cannot read', async () => {
    const path = await bin.install('claude', { listing: { models: CLAUDE_MODELS } });

    expect(await new ClaudeModelSource().list(path)).toEqual([
      {
        id: 'opus',
        label: 'Opus 9',
        resolvedId: 'claude-opus-9',
        efforts: ['low', 'medium', 'high', 'xhigh', 'max'],
        defaultEffort: null,
        isDefault: true,
      },
      {
        id: 'haiku',
        label: 'Haiku 9',
        resolvedId: 'claude-haiku-9',
        efforts: ['low', 'medium'],
        defaultEffort: null,
        isDefault: false,
      },
      {
        id: 'claude-haiku-4',
        label: 'Haiku 4',
        resolvedId: null,
        efforts: [],
        defaultEffort: null,
        isDefault: false,
      },
    ]);
  });

  it('asks Claude only to initialize, without a prompt', async () => {
    const path = await bin.install('claude', { listing: { models: CLAUDE_MODELS } });

    await new ClaudeModelSource().list(path);

    expect(await bin.messages('claude')).toEqual([
      {
        type: 'control_request',
        request_id: 'relay-models',
        request: { subtype: 'initialize' },
      },
    ]);
    const [listing] = await bin.listings('claude');
    expect(listing?.args).toContain('--no-session-persistence');
    expect(listing?.cwd).toContain('relay-ai-');
  });

  it('reads every page of the Codex models and leaves out the hidden ones', async () => {
    const path = await bin.install('codex', {
      listing: {
        pages: [
          [
            codexModel('gpt-9-astra', { isDefault: true }),
            codexModel('gpt-9-lab', { hidden: true }),
          ],
          [codexModel('gpt-9-luna', { defaultReasoningEffort: 'ultra' }), { model: 7 }],
        ],
      },
    });

    expect(await new CodexModelSource().list(path)).toEqual([
      {
        id: 'gpt-9-astra',
        label: 'GPT-9-ASTRA',
        resolvedId: null,
        efforts: ['low', 'high'],
        defaultEffort: 'low',
        isDefault: true,
      },
      {
        id: 'gpt-9-luna',
        label: 'GPT-9-LUNA',
        resolvedId: null,
        efforts: ['low', 'high'],
        defaultEffort: null,
        isDefault: false,
      },
    ]);
    const methods = (await bin.messages('codex')).map(
      (message) => (message as { method: string }).method,
    );
    expect(methods).toEqual(['initialize', 'initialized', 'model/list', 'model/list']);
  });

  it('fails when the CLI ends or stays silent', async () => {
    const claude = await bin.install('claude', { listing: { fails: true } });
    const codex = await bin.install('codex', { listing: { silent: true, pages: [] } });

    await expect(new ClaudeModelSource().list(claude)).rejects.toThrow('ended before it answered');
    await expect(new CodexModelSource({ timeoutMs: 500 }).list(codex)).rejects.toThrow(
      'ended before it answered',
    );
  });

  it('fails when Claude refuses or Codex never reaches the last page', async () => {
    const claude = await bin.install('claude', { listing: { refuses: true } });
    const pages = Array.from({ length: 11 }, (_, index) => [codexModel(`gpt-9-${String(index)}`)]);
    const codex = await bin.install('codex', { listing: { pages } });

    await expect(new ClaudeModelSource().list(claude)).rejects.toThrow('refused to list');
    await expect(new CodexModelSource().list(codex)).rejects.toThrow('more pages');
  });
});
