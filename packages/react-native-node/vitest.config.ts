import { relayVitestPreset } from '@relay/config/vitest';
import { defineConfig, mergeConfig } from 'vitest/config';

export default mergeConfig(
  relayVitestPreset,
  defineConfig({
    test: {
      poolOptions: { forks: { execArgv: ['--disable-warning=DEP0040'] } },
    },
  }),
);
