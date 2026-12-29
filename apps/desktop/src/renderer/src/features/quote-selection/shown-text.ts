const NOT_CONTENT = 'head, style, script, template, noscript';
const UNPAINTED: ReadonlySet<string> = new Set(['hidden', 'collapse']);
const CLIPPED: ReadonlySet<string> = new Set(['hidden', 'clip']);

const styleOf = (element: Element): CSSStyleDeclaration | null =>
  element.ownerDocument.defaultView?.getComputedStyle(element) ?? null;

const clipsEverything = (element: Element, { overflowX, overflowY }: CSSStyleDeclaration) =>
  (CLIPPED.has(overflowY) && element.getBoundingClientRect().height === 0) ||
  (CLIPPED.has(overflowX) && element.getBoundingClientRect().width === 0);

const hidesContent = (element: Element): boolean => {
  const style = styleOf(element);
  return (
    style === null ||
    style.display === 'none' ||
    style.contentVisibility === 'hidden' ||
    style.opacity === '0' ||
    clipsEverything(element, style)
  );
};

const paintsText = (element: Element): boolean => {
  const style = styleOf(element);
  return style !== null && !UNPAINTED.has(style.visibility) && parseFloat(style.fontSize) !== 0;
};

export const shownTextFilter = (): ((node: Text) => boolean) => {
  const known = new Map<Element, boolean>();
  const isOpen = (element: Element | null): boolean => {
    if (element === null) {
      return true;
    }
    const before = known.get(element);
    if (before !== undefined) {
      return before;
    }
    const open = !hidesContent(element) && isOpen(element.parentElement);
    known.set(element, open);
    return open;
  };
  return ({ parentElement: parent }) =>
    parent !== null && parent.closest(NOT_CONTENT) === null && isOpen(parent) && paintsText(parent);
};
