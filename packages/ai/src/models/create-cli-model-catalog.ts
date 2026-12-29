import type { AiModelCatalogRepository, Clock, Logger } from '@relay/engine';
import { CliDetector } from '../detection/cli-detector';
import { CachedAiModelCatalog } from './cached-ai-model-catalog';
import { ClaudeModelSource } from './claude-model-source';
import type { CliModelSourceOptions } from './cli-model-source';
import { CodexModelSource } from './codex-model-source';

export interface CliModelCatalogOptions extends CliModelSourceOptions {
  readonly clock: Clock;
  readonly detector?: CliDetector;
  readonly repository?: AiModelCatalogRepository;
  readonly logger?: Logger;
}

export const createCliModelCatalog = (options: CliModelCatalogOptions): CachedAiModelCatalog =>
  new CachedAiModelCatalog({
    detector: options.detector ?? new CliDetector(),
    sources: [new ClaudeModelSource(options), new CodexModelSource(options)],
    repository: options.repository ?? null,
    clock: options.clock,
    logger: options.logger ?? null,
  });
