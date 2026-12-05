export interface NamedValue {
  readonly name: string;
  readonly value: string;
}

const copyOf = (element: Element): NamedValue[] =>
  [...element.attributes].map(({ name, value }) => ({ name, value }));

const rewrite = (element: Element, attributes: readonly NamedValue[]): void => {
  copyOf(element).forEach(({ name }) => {
    element.removeAttribute(name);
  });
  attributes.forEach(({ name, value }) => {
    element.setAttribute(name, value);
  });
};

export const appendAttributes = (element: Element, added: readonly NamedValue[]): void => {
  if (added.length === 0) {
    return;
  }
  const ordered = [...copyOf(element), ...added];
  rewrite(element, ordered);
  if (element.attributes[0]?.name === ordered[0]?.name) {
    return;
  }
  rewrite(element, [...ordered].reverse());
};
