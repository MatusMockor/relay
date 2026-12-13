const elementCount = (root: ParentNode): number => root.querySelectorAll('*').length;

export const intactHtml = (document: Document): string | null => {
  const html = document.documentElement.outerHTML;
  const reparsed = new DOMParser().parseFromString(html, 'text/html');
  return elementCount(reparsed) === elementCount(document) ? html : null;
};
