/**
 * @jest-environment node
 */
import { join } from 'node:path';
import { nodeAliases } from '@relay/react-native-node/metro';
import { z } from 'zod';

interface ResolutionContext {
  readonly originModulePath: string;
  readonly resolveRequest: (context: ResolutionContext, moduleName: string) => unknown;
}

type ResolveRequest = (context: ResolutionContext, moduleName: string, platform: string) => unknown;

const metroConfigSchema = z.object({
  resolver: z.object({
    resolveRequest: z.custom<ResolveRequest>((value) => typeof value === 'function'),
  }),
});

const APP_ROOT = join(__dirname, '../../..');
const SHIM_ORIGIN = join(APP_ROOT, '../../packages/react-native-node/src/shims/buffer.ts');
const PACKAGE_ORIGIN = join(APP_ROOT, '../../packages/client/src/react.ts');
const aliases = nodeAliases();

const metroConfig: unknown = jest.requireActual('../../../metro.config.cjs');
const { resolveRequest } = metroConfigSchema.parse(metroConfig).resolver;

const resolveFrom = (originModulePath: string, moduleName: string) => {
  const forwarded: { moduleName: string; originModulePath: string }[] = [];
  const context: ResolutionContext = {
    originModulePath,
    resolveRequest: (forwardedContext, forwardedName) => {
      forwarded.push({
        moduleName: forwardedName,
        originModulePath: forwardedContext.originModulePath,
      });
      return { type: 'empty' };
    },
  };
  return { resolution: resolveRequest(context, moduleName, 'ios'), forwarded };
};

describe('metro config', () => {
  it.each(['buffer', 'node:buffer', 'node:crypto'])('resolves %s to its shim file', (name) => {
    const { resolution, forwarded } = resolveFrom(PACKAGE_ORIGIN, name);

    expect(resolution).toEqual({ type: 'sourceFile', filePath: aliases[name] });
    expect(forwarded).toEqual([]);
  });

  it('leaves subpaths of aliased names to the default resolver', () => {
    const { forwarded } = resolveFrom(SHIM_ORIGIN, 'buffer/index.js');

    expect(forwarded).toEqual([{ moduleName: 'buffer/index.js', originModulePath: SHIM_ORIGIN }]);
  });

  it.each(['stream', 'node:zlib', 'events'])(
    'resolves the package directory of %s through the default resolver',
    (name) => {
      const { forwarded } = resolveFrom(PACKAGE_ORIGIN, name);

      expect(forwarded).toEqual([{ moduleName: aliases[name], originModulePath: PACKAGE_ORIGIN }]);
    },
  );

  it.each(['react', 'react/jsx-runtime', '@tanstack/react-query', 'zustand', 'zustand/vanilla'])(
    'resolves %s from the app so every package shares one copy',
    (name) => {
      const { forwarded } = resolveFrom(PACKAGE_ORIGIN, name);

      expect(forwarded).toEqual([
        { moduleName: name, originModulePath: join(APP_ROOT, 'index.ts') },
      ]);
    },
  );
});
