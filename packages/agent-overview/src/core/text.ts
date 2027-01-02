const TITLE_LIMIT = 300;
const EXCERPT_LIMIT = 500;
const UNTITLED = 'Bez názvu';

export const nameOf = (...candidates: readonly (string | null | undefined)[]): string | null =>
  candidates
    .map((candidate) => candidate?.trim() ?? '')
    .find((candidate) => candidate !== '')
    ?.slice(0, TITLE_LIMIT) ?? null;

export const titleOf = (...candidates: readonly (string | null | undefined)[]): string =>
  nameOf(...candidates) ?? UNTITLED;

export const excerptOf = (text: string | null | undefined): string | null => {
  const line = text?.replace(/\s+/g, ' ').trim() ?? '';
  if (line === '') {
    return null;
  }
  return line.length <= EXCERPT_LIMIT ? line : `${line.slice(0, EXCERPT_LIMIT - 1).trimEnd()}…`;
};

export const joinDetails = (details: readonly (string | null)[]): string | null => {
  const present = details.filter((detail) => detail !== null);
  return present.length === 0 ? null : present.join(' ');
};
