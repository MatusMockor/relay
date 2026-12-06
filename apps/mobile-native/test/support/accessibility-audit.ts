import { isHiddenFromAccessibility } from '@testing-library/react-native';
import type { TestInstance } from 'test-renderer';
import { isFixedBelowTarget } from './accessibility-target-size';

export interface AccessibilityProblem {
  readonly label: string | null;
  readonly testID: string | null;
  readonly problem: 'unnamed' | 'no-role' | 'small' | 'nested';
}

const PRESS_HANDLERS = ['onPress', 'onClick', 'onAccessibilityAction'] as const;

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

const isPressable = ({ props }: TestInstance): boolean =>
  PRESS_HANDLERS.some((handler) => typeof props[handler] === 'function');

const isInteractive = (element: TestInstance): boolean =>
  isTextInput(element) || isPressable(element);

const isAudited = (element: TestInstance): boolean =>
  isInteractive(element) || element.props.accessible === true;

const isExposed = (element: TestInstance): boolean =>
  element.props.accessible !== false || isTextInput(element);

const isNamed = (element: TestInstance): boolean =>
  labelOf(element) !== null && (isTextInput(element) || roleOf(element) !== null);

const hasNamedDescendant = (element: TestInstance): boolean =>
  element.queryAll((inner) => inner !== element && isExposed(inner) && isNamed(inner)).length > 0;

const isInsideAccessible = (element: TestInstance): boolean => {
  let ancestor = element.parent;
  while (ancestor !== null) {
    if (ancestor.props.accessible === true) {
      return true;
    }
    ancestor = ancestor.parent;
  }
  return false;
};

const problemsOf = (element: TestInstance): AccessibilityProblem[] => {
  const label = labelOf(element);
  const found = (problem: AccessibilityProblem['problem']): AccessibilityProblem => ({
    label,
    testID: textOf(element.props.testID),
    problem,
  });
  if (!isExposed(element)) {
    return hasNamedDescendant(element) ? [] : [found('unnamed')];
  }
  const interactive = isInteractive(element);
  return [
    ...(label === null ? [found('unnamed')] : []),
    ...(isTextInput(element) || roleOf(element) !== null ? [] : [found('no-role')]),
    ...(interactive && isFixedBelowTarget(element) ? [found('small')] : []),
    ...(interactive && isInsideAccessible(element) ? [found('nested')] : []),
  ];
};

export const auditedElements = (root: TestInstance): readonly TestInstance[] => {
  const cache = new WeakMap<TestInstance, boolean>();
  return root
    .queryAll((element) => isAudited(element))
    .filter((element) => !isHiddenFromAccessibility(element, { cache }));
};

export const auditAccessibility = (root: TestInstance): readonly AccessibilityProblem[] =>
  auditedElements(root).flatMap(problemsOf);
