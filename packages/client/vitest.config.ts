import { fileURLToPath } from 'node:url';
import { relayVitestPreset } from '@relay/config/vitest';
import { defineConfig, mergeConfig } from 'vitest/config';

const localCoreTests = fileURLToPath(new URL('./test/**/*-local.test.tsx', import.meta.url));

export default mergeConfig(
  relayVitestPreset,
  defineConfig({
    test: { environment: 'jsdom', testTransformMode: { ssr: [localCoreTests] } },
  }),
);
