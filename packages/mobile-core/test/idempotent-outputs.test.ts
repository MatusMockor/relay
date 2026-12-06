import { ipcInvokeChannels, ipcStreamChannels } from '@relay/shared/ipc';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { MOBILE_RESULT_SCHEMAS } from '../src/protocol/mobile-request';
import { AUDITED_TRANSFORMS } from './support/audited-transforms';

const FORBIDDEN = new Set(['transform', 'pipe']);
const AUDITED: ReadonlySet<unknown> = new Set(AUDITED_TRANSFORMS.map(({ schema }) => schema));

interface SchemaNode {
  readonly _zod: { readonly def: Record<string, unknown> & { readonly type: string } };
}

const isSchema = (value: unknown): value is SchemaNode =>
  value instanceof z.ZodType && typeof value._zod.def.type === 'string';

const childrenOf = (def: SchemaNode['_zod']['def']): unknown[] => {
  const values = Object.entries(def).flatMap(([key, value]): unknown[] => {
    if (key === 'checks') {
      return [];
    }
    if (Array.isArray(value)) {
      return value as unknown[];
    }
    if (isSchema(value)) {
      return [value];
    }
    if (key === 'shape' && typeof value === 'object' && value !== null) {
      return Object.values(value as Record<string, unknown>);
    }
    return [];
  });
  if (def.type === 'lazy' && typeof def.getter === 'function') {
    return [...values, (def.getter as () => unknown)()];
  }
  return values;
};

const forbiddenNodes = (
  root: z.ZodType,
  label: string,
  audited: ReadonlySet<unknown> = new Set(),
): string[] => {
  const seen = new Set<unknown>();
  const found: string[] = [];
  const visit = (node: unknown, path: string) => {
    if (!isSchema(node) || seen.has(node)) {
      return;
    }
    seen.add(node);
    const { def } = node._zod;
    if (audited.has(node)) {
      childrenOf(def)
        .filter((child) => !isSchema(child) || child._zod.def.type !== 'transform')
        .forEach((child) => {
          visit(child, path);
        });
      return;
    }
    if (FORBIDDEN.has(def.type)) {
      found.push(`${path}: ${def.type}`);
    }
    childrenOf(def).forEach((child) => {
      visit(child, path);
    });
  };
  visit(root, label);
  return found;
};

const outputSchemas = (): [string, z.ZodType][] => [
  ...Object.entries(ipcInvokeChannels).map(([channel, definition]): [string, z.ZodType] => [
    `${channel} output`,
    definition.output,
  ]),
  ...Object.entries(ipcStreamChannels).map(([channel, definition]): [string, z.ZodType] => [
    `${channel} event`,
    definition.event,
  ]),
  ...Object.entries(MOBILE_RESULT_SCHEMAS).map(([kind, schema]): [string, z.ZodType] => [
    `${kind} result`,
    schema,
  ]),
];

describe('bridge output schemas', () => {
  it('walks every output schema', () => {
    expect(outputSchemas().length).toBeGreaterThan(50);
  });

  it('contain no transform or pipe besides the audited ones', () => {
    const found = outputSchemas().flatMap(([label, schema]) =>
      forbiddenNodes(schema, label, AUDITED),
    );

    expect(found).toEqual([]);
  });

  it.each(AUDITED_TRANSFORMS)(
    '$name gives the same value when parsed twice',
    ({ schema, samples }) => {
      samples.forEach((sample) => {
        const once = schema.parse(sample);

        expect(schema.parse(once)).toEqual(once);
      });
    },
  );

  it('finds a transform or a pipe when one is present', () => {
    const transformed = z.object({ items: z.array(z.string().transform((value) => value.length)) });
    const piped = z.lazy(() => z.string().pipe(z.string()));

    expect(forbiddenNodes(transformed, 'transformed')).toEqual([
      'transformed: pipe',
      'transformed: transform',
    ]);
    expect(forbiddenNodes(piped, 'piped')).toEqual(['piped: pipe']);
  });
});
