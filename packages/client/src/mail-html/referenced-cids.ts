import { cidKey, isCidSource } from './cid-key';
import type { SafeMailHtml } from './safe-mail-html';

const collect = (html: SafeMailHtml): ReadonlySet<string> => {
  const document = new DOMParser().parseFromString(html, 'text/html');
  return new Set(
    [...document.querySelectorAll('img')]
      .map((element) => element.getAttribute('src') ?? '')
      .filter(isCidSource)
      .map(cidKey),
  );
};

export const referencedCids = (html: SafeMailHtml): ReadonlySet<string> => {
  try {
    return collect(html);
  } catch {
    return new Set();
  }
};
