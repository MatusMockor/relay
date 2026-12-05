/**
 * @jest-environment node
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';

const APP_ROOT = join(__dirname, '../../..');
const WORKLET_FILES = ['src/core/worker-entry.ts', 'src/core/worklets-channel.ts'];
const RUNTIME_IMPORT = /^import\s+(?!type\s)[^;]*?from\s+'([^'.][^']*)';/gms;
const WORKLETS_PACKAGE = 'react-native-worklets';

const PluginOptionsSchema = z.object({
  importForwarding: z.object({ moduleNames: z.array(z.string()) }),
});
type BabelConfigFactory = (api: { readonly cache: (forever: boolean) => void }) => unknown;

const BabelConfigSchema = z.object({
  default: z.custom<BabelConfigFactory>((value) => typeof value === 'function'),
});
const PluginEntrySchema = z.tuple([z.literal('react-native-worklets/plugin'), PluginOptionsSchema]);
const ConfigSchema = z.object({ plugins: z.array(z.unknown()) });

const forwardedModules = (): readonly string[] => {
  const module: unknown = jest.requireActual('../../../babel.config.js');
  const config = ConfigSchema.parse(
    BabelConfigSchema.parse(module).default({ cache: () => undefined }),
  );
  const options = config.plugins.flatMap((entry) => {
    const parsed = PluginEntrySchema.safeParse(entry);
    return parsed.success ? [parsed.data[1]] : [];
  });
  expect(options).toHaveLength(1);
  return options[0]?.importForwarding.moduleNames ?? [];
};

const runtimeImportsOf = (file: string): readonly string[] =>
  [...readFileSync(join(APP_ROOT, file), 'utf8').matchAll(RUNTIME_IMPORT)]
    .map((match) => match[1])
    .filter((specifier): specifier is string => specifier !== undefined);

const isForwarded = (specifier: string, modules: readonly string[]): boolean =>
  modules.some((name) => specifier === name || specifier.startsWith(`${name}/`));

describe('worker import forwarding', () => {
  it.each(WORKLET_FILES)('forwards every package %s imports at runtime', (file) => {
    const modules = forwardedModules();

    const captured = runtimeImportsOf(file).filter(
      (specifier) => specifier !== WORKLETS_PACKAGE && !isForwarded(specifier, modules),
    );

    expect(captured).toEqual([]);
  });
});
