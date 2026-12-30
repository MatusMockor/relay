import { createCliRunnerRegistry } from '@relay/ai';
import type { AiModelAvailability, AiRunnerRegistry } from '@relay/engine';
import type { ServerConfig } from '../config/server-config';
import { createServerCliDetector } from './ai-cli-detector';

export const createServerAiRunnerRegistry = (
  config: ServerConfig,
  modelAvailability: AiModelAvailability,
): AiRunnerRegistry =>
  createCliRunnerRegistry({
    location: 'server',
    detector: createServerCliDetector(config),
    modelAvailability,
  });
