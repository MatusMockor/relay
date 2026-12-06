import { isHiddenFromAccessibility } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import type { TestInstance } from 'test-renderer';
import { z } from 'zod';

export interface AccessibilityProblem {
  readonly label: string | null;
  readonly testID: string | null;
  readonly problem: 'unnamed' | 'no-role' | 'small';
}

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

const textOf = (value: unknown): string | null =>
  typeof value === 'string' && value.trim() !== '' ? value : null;

const textContentOf = (element: TestInstance): string =>
  element.children
    .map((child) => (typeof child === 'string' ? child : textContentOf(child)))
    .join('');

const labelOf = (element: TestInstance): string | null =>
  textOf(element.props.accessibilityLabel) ??
  textOf(element.props['aria-label']) ??
  (element.type === 'Text' ? textOf(textContentOf(element)) : null);

const roleOf = ({ props }: TestInstance): string | null => {
  const role = textOf(props.role) ?? textOf(props.accessibilityRole);
  return role === 'none' ? null : role;
};

const isTextInput = (element: TestInstance): boolean => element.type === 'TextInput';

const PRESS_HANDLERS = ['onPress', 'onClick', 'onAccessibilityAction'] as const;

const isPressable = ({ props }: TestInstance): boolean =>
  PRESS_HANDLERS.some((handler) => typeof props[handler] === 'function');

const isAudited = (element: TestInstance): boolean =>
  isTextInput(element) || isPressable(element) || element.props.accessible === true;

const isExposed = (element: TestInstance): boolean =>
  element.props.accessible !== false || isTextInput(element);

const isSmall = (element: TestInstance): boolean => {
  if (!isTextInput(element) && !isPressable(element)) {
    return false;
  }
  const size = SizeSchema.parse(StyleSheet.flatten(element.props.style) ?? {});
  const slop = SlopSchema.parse(element.props.hitSlop ?? undefined);
  const below = (fixed: number | undefined, min: number | undefined, extra: number): boolean =>
    fixed !== undefined && Math.max(fixed, min ?? 0) + extra < MIN_TARGET;
  return (
    below(size.width, size.minWidth, slop.left + slop.right) ||
    below(size.height, size.minHeight, slop.top + slop.bottom)
  );
};

const problemsOf = (element: TestInstance): AccessibilityProblem[] => {
  const label = labelOf(element);
  const testID = textOf(element.props.testID);
  const found = (problem: AccessibilityProblem['problem']): AccessibilityProblem => ({
    label,
    testID,
    problem,
  });
  return [
    ...(label === null ? [found('unnamed')] : []),
    ...(isTextInput(element) || roleOf(element) !== null ? [] : [found('no-role')]),
    ...(isSmall(element) ? [found('small')] : []),
  ];
};

export const auditAccessibility = (root: TestInstance): readonly AccessibilityProblem[] => {
  const cache = new WeakMap<TestInstance, boolean>();
  return root
    .queryAll((element) => isAudited(element))
    .filter((element) => isExposed(element) && !isHiddenFromAccessibility(element, { cache }))
    .flatMap(problemsOf);
};
