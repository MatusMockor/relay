export const unwrapElement = (element: Element): void => {
  const content = element.ownerDocument.createDocumentFragment();
  while (element.firstChild !== null) {
    content.appendChild(element.firstChild);
  }
  element.replaceWith(content);
};
