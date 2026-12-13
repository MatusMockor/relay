const CSS_SPACE = /^[ \t\n\r\f]$/;

export const isCssSpace = (char: string): boolean => CSS_SPACE.test(char);

export const cssTrimStart = (text: string): string => {
  let start = 0;
  while (start < text.length && isCssSpace(text.charAt(start))) {
    start += 1;
  }
  return text.slice(start);
};

export const cssTrimEnd = (text: string): string => {
  let end = text.length;
  while (end > 0 && isCssSpace(text.charAt(end - 1))) {
    end -= 1;
  }
  return text.slice(0, end);
};

export const cssTrim = (text: string): string => cssTrimEnd(cssTrimStart(text));

export const asciiLower = (text: string): string =>
  text.replace(/[A-Z]/g, (char) => char.toLowerCase());
