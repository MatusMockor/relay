import { cidKey, compactBase64, decodedSize, isBase64 } from './cid-key';
import type { SafeMailHtml } from './safe-mail-html';

export interface CidImage {
  readonly contentType: string;
  readonly base64: string;
}

export interface CidCaps {
  readonly maxImages: number;
  readonly maxBytesEach: number;
  readonly maxBytesTotal: number;
}

export interface InlinedCidImages {
  readonly html: SafeMailHtml;
  readonly inlined: number;
  readonly skipped: number;
}

export const MOBILE_CID_CAPS: CidCaps = {
  maxImages: 10,
  maxBytesEach: 2_000_000,
  maxBytesTotal: 8_000_000,
};

export const CID_IMAGE_TYPES: ReadonlySet<string> = new Set([
  'image/png',
  'image/jpeg',
  'image/gif',
  'image/webp',
]);

const DOCTYPE = '<!doctype html>';
const CID_SOURCE = /^\s*cid:/i;

interface Budget {
  inlined: number;
  skipped: number;
  bytes: number;
}

const contentTypeOf = (image: CidImage): string => image.contentType.trim().toLowerCase();

const fits = (contentType: string, data: string, budget: Budget, caps: CidCaps): boolean => {
  if (!CID_IMAGE_TYPES.has(contentType) || !isBase64(data)) {
    return false;
  }
  const size = decodedSize(data);
  return (
    budget.inlined < caps.maxImages &&
    size <= caps.maxBytesEach &&
    budget.bytes + size <= caps.maxBytesTotal
  );
};

const inlineImage = (
  element: Element,
  images: ReadonlyMap<string, CidImage>,
  budget: Budget,
  caps: CidCaps,
): void => {
  const image = images.get(cidKey(element.getAttribute('src') ?? ''));
  if (image === undefined) {
    budget.skipped += 1;
    return;
  }
  const contentType = contentTypeOf(image);
  const data = compactBase64(image.base64);
  if (!fits(contentType, data, budget, caps)) {
    budget.skipped += 1;
    return;
  }
  element.setAttribute('src', `data:${contentType};base64,${data}`);
  budget.inlined += 1;
  budget.bytes += decodedSize(data);
};

const inline = (
  html: SafeMailHtml,
  images: ReadonlyMap<string, CidImage>,
  caps: CidCaps,
): InlinedCidImages => {
  const document = new DOMParser().parseFromString(html, 'text/html');
  const keyed = new Map([...images].map(([id, image]) => [cidKey(id), image]));
  const budget: Budget = { inlined: 0, skipped: 0, bytes: 0 };
  [...document.querySelectorAll('img')]
    .filter((element) => CID_SOURCE.test(element.getAttribute('src') ?? ''))
    .forEach((element) => {
      inlineImage(element, keyed, budget, caps);
    });
  if (budget.inlined === 0) {
    return { html, inlined: 0, skipped: budget.skipped };
  }
  const output = `${DOCTYPE}${document.documentElement.outerHTML}` as SafeMailHtml;
  return { html: output, inlined: budget.inlined, skipped: budget.skipped };
};

export const inlineCidImages = (
  html: SafeMailHtml,
  images: ReadonlyMap<string, CidImage>,
  caps: CidCaps,
): InlinedCidImages => {
  try {
    return inline(html, images, caps);
  } catch {
    return { html, inlined: 0, skipped: 0 };
  }
};
