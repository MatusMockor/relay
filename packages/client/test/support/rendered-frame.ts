import { buildMailDocument, type MailPalette, mailLook } from '@relay/client/mail-html';

export interface RenderedFrame {
  readonly document: Document;
  readonly colorOf: (selector: string) => string;
  readonly scheme: () => string;
}

export const renderFrame = (html: string, palette: MailPalette): RenderedFrame => {
  const frame = document.createElement('iframe');
  document.body.append(frame);
  const view = frame.contentWindow ?? window;
  const inner = frame.contentDocument ?? document;
  const page = buildMailDocument(html, { allowRemote: true, look: mailLook(html, palette) });
  const parsed = new DOMParser().parseFromString(page, 'text/html');
  inner.replaceChild(inner.importNode(parsed.documentElement, true), inner.documentElement);
  const styleOf = (element: Element | null): CSSStyleDeclaration =>
    view.getComputedStyle(element ?? inner.body);
  return {
    document: inner,
    colorOf: (selector) => styleOf(inner.querySelector(selector)).color,
    scheme: () => styleOf(inner.documentElement).getPropertyValue('color-scheme'),
  };
};
