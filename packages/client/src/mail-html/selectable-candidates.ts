import { parseSrcset, type SrcsetCandidate } from './srcset';

const PERMITTED_URL_PATTERN = /^\s*(?:data|cid):/i;

const isUnselectableToken = (token: string): boolean => {
  const value = Number(token.slice(0, -1));
  if (token.endsWith('w')) {
    return value <= 0;
  }
  return token.endsWith('x') && value === 0;
};

const isSelectable = (candidate: SrcsetCandidate): boolean =>
  PERMITTED_URL_PATTERN.test(candidate.url) &&
  !candidate.descriptor.split(/\s+/).some(isUnselectableToken);

export const selectableCandidates = (element: Element): number =>
  parseSrcset(element.getAttribute('srcset') ?? '').filter(isSelectable).length;

const isSelectableSource = (element: Element): boolean =>
  element.localName === 'source' && selectableCandidates(element) > 0;

const pictureHasSelectableSource = (picture: Element): boolean => {
  let child = picture.firstElementChild;
  while (child !== null && !isSelectableSource(child)) {
    child = child.nextElementSibling;
  }
  return child !== null;
};

export type SourceLookup = (image: Element) => boolean;

export const createSourceLookup = (): SourceLookup => {
  const results = new WeakMap<Element, boolean>();
  return (image) => {
    const picture = image.parentElement;
    if (picture?.tagName !== 'PICTURE') {
      return false;
    }
    const result = results.get(picture) ?? pictureHasSelectableSource(picture);
    results.set(picture, result);
    return result;
  };
};
