export const singleLine = (text: string, maxLength: number): string =>
  clip(text.replace(/\s+/g, ' ').trim(), maxLength, '...');

export const clip = (text: string, maxLength: number, mark: string): string => {
  if (text.length <= maxLength) {
    return text;
  }
  const kept = text.slice(0, Math.max(0, maxLength - mark.length));
  return `${kept.replace(/[\uD800-\uDBFF]$/, '')}${mark}`;
};
