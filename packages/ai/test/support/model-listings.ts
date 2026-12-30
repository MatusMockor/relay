import type { AiModelCatalogRepository, Clock } from '@relay/engine';
import type { AiRunnerModels } from '@relay/shared/domain';

const CLAUDE_EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max'];

export const CLAUDE_MODELS = [
  {
    value: 'default',
    resolvedModel: 'claude-opus-9',
    displayName: 'Default (recommended)',
    supportedEffortLevels: CLAUDE_EFFORTS,
  },
  {
    value: 'opus',
    resolvedModel: 'claude-opus-9',
    displayName: 'Opus 9',
    supportedEffortLevels: CLAUDE_EFFORTS,
  },
  {
    value: 'haiku',
    resolvedModel: 'claude-haiku-9',
    displayName: 'Haiku 9',
    supportedEffortLevels: ['low', 'medium', 'galactic'],
  },
  { value: 'claude-haiku-4', displayName: 'Haiku 4' },
  { value: 'broken' },
];

export const codexModel = (model: string, extra: object = {}) => ({
  id: model,
  model,
  displayName: model.toUpperCase(),
  hidden: false,
  isDefault: false,
  supportedReasoningEfforts: ['low', 'high', 'ultra'].map((reasoningEffort) => ({
    reasoningEffort,
    description: '',
  })),
  defaultReasoningEffort: 'low',
  ...extra,
});

export class ManualClock implements Clock {
  private time = Date.parse('2026-12-29T08:00:00.000Z');

  now(): Date {
    return new Date(this.time);
  }

  advance(ms: number): void {
    this.time += ms;
  }
}

export class MemoryModelCatalogRepository implements AiModelCatalogRepository {
  constructor(public entries: readonly AiRunnerModels[] = []) {}

  load(): Promise<readonly AiRunnerModels[]> {
    return Promise.resolve(this.entries);
  }

  save(entries: readonly AiRunnerModels[]): Promise<void> {
    this.entries = entries;
    return Promise.resolve();
  }
}
