const CLIPPED_MARK = '[skrátené]';
const MAX_LINK_LENGTH = 2_000;
const UNPAIRED_END = /[\uD800-\uDBFF]$/;

export const singleLine = (text: string): string => text.replace(/\s+/g, ' ').trim();

export const clip = (text: string, limit: number): string => {
  if (text.length <= limit) {
    return text;
  }
  const kept = text.slice(0, limit - CLIPPED_MARK.length - 1).replace(UNPAIRED_END, '');
  return `${kept}\n${CLIPPED_MARK}`;
};

export const linkOrNull = (url: string | null): string | null => {
  if (url === null || !URL.canParse(url)) {
    return null;
  }
  const link = new URL(url);
  const isPlain = link.protocol === 'https:' && link.username === '' && link.password === '';
  if (!isPlain || link.href.length > MAX_LINK_LENGTH) {
    return null;
  }
  return link.href;
};

export const joinLines = (lines: readonly (string | null)[]): string =>
  lines.filter((line) => line !== null).join('\n');
