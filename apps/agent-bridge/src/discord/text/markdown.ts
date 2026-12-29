const MARKDOWN = /[\\*_~`|<>[\]()#\-+@:.]/g;
const WHITESPACE = /\s+/g;
const HIGH_SURROGATE_END = /[\uD800-\uDBFF]$/;

export const clip = (text: string, limit: number): string => {
  if (text.length <= limit) {
    return text;
  }
  return `${text.slice(0, limit - 3).replace(HIGH_SURROGATE_END, '')}...`;
};

export const singleLine = (text: string): string => text.replace(WHITESPACE, ' ').trim();

export const escapeMarkdown = (text: string): string => text.replace(MARKDOWN, '\\$&');

export const plainText = (text: string, limit: number): string =>
  escapeMarkdown(clip(singleLine(text), limit));
