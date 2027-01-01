const WORK_PATH = /^\/(?![/\\])/;
const DOCUMENT_ANCHOR = /^#document-(.+)$/;
const MAX_LENGTH = 2_048;

export const isWorkPath = (href: string): boolean =>
  href.length <= MAX_LENGTH && WORK_PATH.test(href);

const decoded = (text: string): string | null => {
  try {
    return decodeURIComponent(text);
  } catch {
    return null;
  }
};

export const documentKeyOf = (href: string): string | null => {
  const start = href.indexOf('#');
  const key = start < 0 ? undefined : DOCUMENT_ANCHOR.exec(href.slice(start))?.[1];
  return key === undefined ? null : decoded(key);
};
