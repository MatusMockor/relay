const HIDDEN = 'head, style, script, template, noscript';

const isShown = (node: Node): boolean => node.parentElement?.closest(HIDDEN) === null;

const textNodes = (root: Element): Text[] => {
  const walker = root.ownerDocument.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const found: Text[] = [];
  let node = walker.nextNode();
  while (node !== null) {
    found.push(node as Text);
    node = walker.nextNode();
  }
  return found.filter(isShown);
};

const partBefore = (range: Range, node: Text): string => {
  if (node === range.startContainer) {
    return node.data.slice(0, range.startOffset);
  }
  return range.comparePoint(node, node.length) < 0 ? node.data : '';
};

const partAfter = (range: Range, node: Text): string => {
  if (node === range.endContainer) {
    return node.data.slice(range.endOffset);
  }
  return range.comparePoint(node, 0) > 0 ? node.data : '';
};

export const textAround = (
  root: Element,
  range: Range,
): { readonly before: string; readonly after: string } => {
  const nodes = textNodes(root);
  return {
    before: nodes.map((node) => partBefore(range, node)).join(''),
    after: nodes.map((node) => partAfter(range, node)).join(''),
  };
};
