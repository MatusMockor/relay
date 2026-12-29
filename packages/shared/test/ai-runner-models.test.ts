import { describe, expect, it } from 'vitest';
import {
  AiModelCatalogSchema,
  defaultAiModel,
  findAiModel,
  modelsOf,
  UserSettingsSchema,
  DEFAULT_USER_SETTINGS,
} from '../src/domain';

const option = (id: string, extra: object = {}) => ({
  id,
  label: id,
  resolvedId: null,
  efforts: ['low', 'high'],
  defaultEffort: 'low',
  isDefault: false,
  ...extra,
});

describe('live AI model catalog', () => {
  it('drops efforts this version does not know and keeps the model', () => {
    const [entry] = AiModelCatalogSchema.parse([
      {
        runner: 'codex',
        refreshedAt: null,
        models: [
          option('gpt-99-nova', {
            efforts: ['low', 'ultra', 'max', 'low'],
            defaultEffort: 'persistent',
          }),
        ],
      },
    ]);

    expect(entry?.models).toEqual([
      expect.objectContaining({ id: 'gpt-99-nova', efforts: ['low', 'max'], defaultEffort: null }),
    ]);
  });

  it('finds a model by its id first and then by the dated model behind an alias', () => {
    const catalog = AiModelCatalogSchema.parse([
      {
        runner: 'claude',
        refreshedAt: '2026-12-29T08:00:00.000Z',
        models: [
          option('haiku', { resolvedId: 'claude-haiku-9', isDefault: true }),
          option('claude-haiku-8', { resolvedId: 'claude-haiku-8' }),
        ],
      },
    ]);

    expect(findAiModel(catalog, 'claude', 'claude-haiku-9')?.id).toBe('haiku');
    expect(findAiModel(catalog, 'claude', 'claude-haiku-8')?.id).toBe('claude-haiku-8');
    expect(findAiModel(catalog, 'claude', 'claude-haiku-7')).toBeNull();
    expect(defaultAiModel(catalog, 'claude')?.id).toBe('haiku');
    expect(defaultAiModel(catalog, 'codex')).toBeNull();
    expect(modelsOf(catalog, 'codex')).toEqual([]);
  });

  it('keeps a dated background model stored by an earlier version', () => {
    const backgroundModel = { runner: 'claude', model: 'claude-haiku-5-5', effort: 'low' };
    const stored = {
      ...DEFAULT_USER_SETTINGS,
      ai: { ...DEFAULT_USER_SETTINGS.ai, backgroundModel },
    };

    expect(UserSettingsSchema.parse(stored).ai.backgroundModel).toEqual(backgroundModel);
  });
});
