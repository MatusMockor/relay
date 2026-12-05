import { hasRemoteImagesIn } from './html-mail';
import { isRemoteUrl } from './srcset';

const IMAGE_SET_START = /image-set\(/i;
const REMOTE_START = /\s*(?:https?:)?\/\//iy;
const QUOTES: ReadonlySet<string> = new Set(['"', "'"]);
const DECLARATION_END: ReadonlySet<string> = new Set([';', '{', '}']);
const SVG_IMAGES: ReadonlySet<string> = new Set(['image', 'feimage']);
const SVG_IMAGE_LINKS = ['href', 'xlink:href'];

const closingQuoteOf = (text: string, quote: string, from: number): number => {
  for (let index = from; index < text.length; index += 1) {
    if (text[index] === '\\') {
      index += 1;
      continue;
    }
    if (text[index] === quote) {
      return index;
    }
  }
  return text.length;
};

const startsRemote = (text: string, from: number): boolean => {
  REMOTE_START.lastIndex = from;
  return REMOTE_START.test(text);
};

const hasRemoteCandidate = (argument: string): boolean => {
  let index = 0;
  while (index < argument.length) {
    const char = argument[index] ?? '';
    if (DECLARATION_END.has(char)) {
      return false;
    }
    if (!QUOTES.has(char)) {
      index += 1;
      continue;
    }
    if (startsRemote(argument, index + 1)) {
      return true;
    }
    index = closingQuoteOf(argument, char, index + 1) + 1;
  }
  return false;
};

const hasRemoteImageSet = (css: string): boolean =>
  css.split(IMAGE_SET_START).slice(1).some(hasRemoteCandidate);

const isSvgImage = (element: Element): boolean => SVG_IMAGES.has(element.localName.toLowerCase());

const isRemoteSvgImage = (image: Element): boolean =>
  SVG_IMAGE_LINKS.some((name) => isRemoteUrl(image.getAttribute(name) ?? ''));

const hasRemoteBackground = (element: Element): boolean =>
  isRemoteUrl(element.getAttribute('background') ?? '');

const cssTextsOf = (document: Document): string[] => [
  ...[...document.querySelectorAll('style')].map((style) => style.textContent),
  ...[...document.querySelectorAll('[style]')].map(
    (element) => element.getAttribute('style') ?? '',
  ),
];

export const hasNativeRemoteImages = (html: string): boolean => {
  const document = new DOMParser().parseFromString(html, 'text/html');
  return (
    hasRemoteImagesIn(document, html) ||
    [...document.querySelectorAll('svg *')].filter(isSvgImage).some(isRemoteSvgImage) ||
    [...document.querySelectorAll('[background]')].some(hasRemoteBackground) ||
    cssTextsOf(document).some(hasRemoteImageSet)
  );
};
