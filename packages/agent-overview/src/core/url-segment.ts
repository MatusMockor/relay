export const encodeSegment = (value: string): string =>
  encodeURIComponent(value).replace(
    /[.!~*'()]/g,
    (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`,
  );

export const withoutTrailingSlash = (url: string): string => url.replace(/\/+$/, '');
