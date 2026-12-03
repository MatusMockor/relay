import { build, type Plugin } from 'esbuild';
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

export const bundleInputs = async (entryPoints: string[]): Promise<string[]> => {
  const result = await build({
    entryPoints,
    bundle: true,
    write: false,
    metafile: true,
    outdir: 'out',
    platform: 'browser',
    format: 'esm',
    mainFields: ['react-native', 'browser', 'main'],
    logLevel: 'silent',
    plugins: [metroAliasPlugin(nodeAliases())],
  });
  return Object.keys(result.metafile.inputs);
};
