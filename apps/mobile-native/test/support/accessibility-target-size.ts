import { StyleSheet } from 'react-native';
import type { TestInstance } from 'test-renderer';
import { z } from 'zod';

const MIN_TARGET = 44;

const SizeSchema = z.object({
  width: z.number().optional().catch(undefined),
  height: z.number().optional().catch(undefined),
  minWidth: z.number().optional().catch(undefined),
  minHeight: z.number().optional().catch(undefined),
});

const SlopSchema = z.union([
  z.number().transform((all) => ({ top: all, bottom: all, left: all, right: all })),
  z
    .object({
      top: z.number().default(0),
      bottom: z.number().default(0),
      left: z.number().default(0),
      right: z.number().default(0),
    })
    .default({ top: 0, bottom: 0, left: 0, right: 0 }),
]);

const below = (fixed: number | undefined, min: number | undefined, extra: number): boolean =>
  fixed !== undefined && Math.max(fixed, min ?? 0) + extra < MIN_TARGET;

export const isFixedBelowTarget = ({ props }: TestInstance): boolean => {
  const size = SizeSchema.parse(StyleSheet.flatten(props.style) ?? {});
  const slop = SlopSchema.parse(props.hitSlop ?? undefined);
  return (
    below(size.width, size.minWidth, slop.left + slop.right) ||
    below(size.height, size.minHeight, slop.top + slop.bottom)
  );
};
