import type { Rgba } from './css-color';
import { type Backdrop, isPanelColor } from './dark-colors';

const QUOTED = /["']/;

const reaches = (element: Element, surface: Backdrop, selector: string | null): boolean => {
  if (selector === null || QUOTED.test(selector)) {
    return true;
  }
  try {
    const scope =
      surface === 'own' ? element.matches(selector) : element.closest(selector) !== null;
    return scope || element.querySelector(selector) !== null;
  } catch {
    return true;
  }
};

const isOffPanel = (surface: Backdrop, panel: Rgba): boolean =>
  surface === 'own' || !isPanelColor(surface, panel);

export const landsOffPanel = (
  surfaces: ReadonlyMap<Element, Backdrop>,
  selectors: readonly (string | null)[],
  panel: Rgba,
): boolean =>
  [...surfaces].some(
    ([element, surface]) =>
      isOffPanel(surface, panel) &&
      selectors.some((selector) => reaches(element, surface, selector)),
  );
