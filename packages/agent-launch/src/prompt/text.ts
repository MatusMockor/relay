const MAX_LINK_LENGTH = 2000;
const MAX_PLAIN_LINK_LENGTH = 300;
const PLAIN_LINK = /^[\w./:?=&@-]+$/;

export const singleLine = (text: string, maxLength: number): string =>
  clip(text.replace(/\s+/g, ' ').trim(), maxLength, '...');

export const clip = (text: string, maxLength: number, mark: string): string => {
  if (text.length <= maxLength) {
    return text;
  }
  const kept = text.slice(0, Math.max(0, maxLength - mark.length));
  return `${kept.replace(/[\uD800-\uDBFF]$/, '')}${mark}`;
};

export const safeLink = (value: string | null): string | null => {
  if (value === null || !URL.canParse(value)) {
    return null;
  }
  const url = new URL(value);
  const isPlain = url.protocol === 'https:' && url.username === '' && url.password === '';
  if (!isPlain || url.href.length > MAX_LINK_LENGTH) {
    return null;
  }
  return url.href;
};

export const plainLink = (value: string | null): string | null => {
  const link = safeLink(value);
  if (link === null || link !== value || link.length > MAX_PLAIN_LINK_LENGTH) {
    return null;
  }
  return PLAIN_LINK.test(link) ? link : null;
};
