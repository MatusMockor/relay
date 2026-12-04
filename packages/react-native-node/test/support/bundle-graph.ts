import { fileURLToPath } from 'node:url';
import { build, type BuildOptions, type Plugin } from 'esbuild';
import { nodeAliases } from '../../src/metro/node-aliases.cjs';

const metroAliasPlugin = (aliases: Record<string, string>): Plugin => ({
  name: 'metro-aliases',
  setup(pluginBuild) {
    pluginBuild.onResolve({ filter: /.*/ }, async (args) => {
      const target = aliases[args.path];
      if (target === undefined) {
        return undefined;
      }
      const resolved = await pluginBuild.resolve(target, {
        kind: args.kind,
        resolveDir: args.resolveDir,
      });
      return { path: resolved.path, errors: resolved.errors };
    });
  },
});

const PACKAGE_ROOT = fileURLToPath(new URL('../..', import.meta.url));

const sharedOptions: BuildOptions = {
  bundle: true,
  write: false,
  platform: 'browser',
  mainFields: ['react-native', 'browser', 'main'],
  logLevel: 'silent',
  plugins: [metroAliasPlugin(nodeAliases())],
};

export const bundleScript = async (contents: string): Promise<string> => {
  const result = await build({
    ...sharedOptions,
    stdin: { contents, resolveDir: PACKAGE_ROOT, loader: 'ts' },
    format: 'iife',
  });
  return (result.outputFiles ?? []).map((file) => file.text).join('\n');
};

export const bundleInputs = async (entryPoints: string[]): Promise<string[]> => {
  const result = await build({
    ...sharedOptions,
    entryPoints,
    metafile: true,
    outdir: 'out',
    format: 'esm',
  });
  return Object.keys(result.metafile.inputs);
};
