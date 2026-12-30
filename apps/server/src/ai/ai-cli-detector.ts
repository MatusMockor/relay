import { CliDetector, CliLocator } from '@relay/ai';
import type { ServerConfig } from '../config/server-config';

const createLocator = (cliPath: string | null): CliLocator =>
  cliPath === null ? new CliLocator() : new CliLocator({ pathEnv: cliPath, extraDirs: [] });

export const createServerCliDetector = (config: ServerConfig): CliDetector =>
  new CliDetector({ locator: createLocator(config.ai.cliPath) });
