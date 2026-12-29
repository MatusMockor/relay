import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { build } from 'vite';
import { describe, expect, it } from 'vitest';

const DESKTOP = resolve(import.meta.dirname, '../..');
const { resolve: resolvePackage } = createRequire(import.meta.url);
const PURE_ENTRIES = ['@relay/agent-launch/choice', '@relay/discord-bridge/notices'];

describe('the parts of Node packages that the window uses', () => {
  it.each(PURE_ENTRIES)('%s bundles for a browser without Node modules', async (entry) => {
    const externalized: string[] = [];
    await build({
      configFile: false,
      root: DESKTOP,
      logLevel: 'silent',
      build: {
        write: false,
        lib: { entry: resolvePackage(entry), formats: ['es'], fileName: 'entry' },
      },
      plugins: [
        {
          name: 'find-node-modules',
          moduleParsed: ({ id }) => {
            if (id.includes('__vite-browser-external')) {
              externalized.push(id);
            }
          },
        },
      ],
    });

    expect(externalized).toEqual([]);
  });
});
