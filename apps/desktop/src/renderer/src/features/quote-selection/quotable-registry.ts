import type { ChatQuoteSource } from '@relay/shared';

export interface Quotable {
  readonly root: Element;
  readonly source: ChatQuoteSource;
}

const sources = new WeakMap<Element, ChatQuoteSource>();

export const registerQuotable = (root: Element, source: ChatQuoteSource): (() => void) => {
  sources.set(root, source);
  return () => {
    sources.delete(root);
  };
};

const elementOf = (node: Node): Element | null =>
  node.nodeType === Node.ELEMENT_NODE ? (node as Element) : node.parentElement;

export const quotableAt = (node: Node): Quotable | null => {
  let root = elementOf(node);
  while (root !== null) {
    const source = sources.get(root);
    if (source !== undefined) {
      return { root, source };
    }
    root = root.parentElement;
  }
  return null;
};
