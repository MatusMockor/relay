import { JSDOM } from 'jsdom';

const { DOMParser: HtmlParser } = new JSDOM('').window;

const canonicalAttributes = (element: Element): void => {
  const attributes = [...element.attributes]
    .map(({ name, value }) => ({ name, value }))
    .filter(({ name, value }) => name !== 'style' || value.trim() !== '')
    .sort((left, right) => left.name.localeCompare(right.name));
  [...element.attributes].forEach(({ name }) => {
    element.removeAttribute(name);
  });
  attributes.forEach(({ name, value }) => {
    element.setAttribute(name, value);
  });
};

export const canonicalHtml = (html: string): string => {
  const document = new HtmlParser().parseFromString(html, 'text/html');
  document.querySelectorAll('*').forEach(canonicalAttributes);
  return document.documentElement.outerHTML;
};
