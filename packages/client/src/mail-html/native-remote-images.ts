import { hasRemoteImagesIn } from './html-mail';
import { isRemoteUrl } from './srcset';

const IMAGE_SET_START = /image-set\(/i;
const REMOTE_IMAGE_SET_ARGUMENT = /^[^;{}]*?["']\s*(?:https?:)?\/\//i;
const SVG_IMAGES: ReadonlySet<string> = new Set(['image', 'feimage']);
const SVG_IMAGE_LINKS = ['href', 'xlink:href'];

const hasRemoteImageSet = (css: string): boolean =>
  css
    .split(IMAGE_SET_START)
    .slice(1)
    .some((argument) => REMOTE_IMAGE_SET_ARGUMENT.test(argument));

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
