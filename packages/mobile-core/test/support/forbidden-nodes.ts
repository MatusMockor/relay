import { z } from 'zod';

const FORBIDDEN = new Set(['transform', 'pipe']);

const IDEMPOTENT_OVERWRITES: ReadonlySet<string> = new Set([
  '(input) => input.trim()',
  '(input) => input.toLowerCase()',
  '(input) => input.toUpperCase()',
]);

type Def = Record<string, unknown> & { readonly type: string };

interface SchemaNode {
  readonly _zod: { readonly def: Def };
}

const isSchema = (value: unknown): value is SchemaNode =>
  value instanceof z.ZodType && typeof value._zod.def.type === 'string';

const OverwriteCheckSchema = z.object({
  _zod: z.object({
    def: z.object({
      check: z.literal('overwrite'),
      tx: z.custom<() => unknown>((value) => typeof value === 'function'),
    }),
  }),
});

const unauditedOverwrites = (def: Def): number => {
  const checks = Array.isArray(def.checks) ? (def.checks as unknown[]) : [];
  return checks.filter((check) => {
    const overwrite = OverwriteCheckSchema.safeParse(check);
    return overwrite.success && !IDEMPOTENT_OVERWRITES.has(String(overwrite.data._zod.def.tx));
  }).length;
};

const childrenOf = (def: Def): unknown[] => {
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

const isTransform = (child: unknown): boolean =>
  isSchema(child) && child._zod.def.type === 'transform';

export const forbiddenNodes = (
  root: z.ZodType,
  label: string,
  audited: ReadonlySet<unknown> = new Set(),
): string[] => {
  const seen = new Set<unknown>();
  const found: string[] = [];
  const visit = (node: unknown) => {
    if (!isSchema(node) || seen.has(node)) {
      return;
    }
    seen.add(node);
    const { def } = node._zod;
    const overwrites = unauditedOverwrites(def);
    found.push(...Array.from({ length: overwrites }, () => `${label}: overwrite`));
    if (audited.has(node)) {
      childrenOf(def)
        .filter((child) => !isTransform(child))
        .forEach(visit);
      return;
    }
    if (FORBIDDEN.has(def.type)) {
      found.push(`${label}: ${def.type}`);
    }
    childrenOf(def).forEach(visit);
  };
  visit(root);
  return found;
};
