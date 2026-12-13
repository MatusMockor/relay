import type { Backdrop } from './dark-colors';

const QUOTED = /["']/;

const reaches = (element: Element, selector: string): boolean => {
  if (QUOTED.test(selector)) {
    return true;
  }
  try {
    return element.matches(selector) || element.querySelector(selector) !== null;
  } catch {
    return true;
  }
};

export const landsOnKeptSurface = (
  surfaces: ReadonlyMap<Element, Backdrop>,
  selectors: readonly string[],
): boolean =>
  [...surfaces].some(
    ([element, surface]) =>
      surface === 'own' && selectors.some((selector) => reaches(element, selector)),
  );
