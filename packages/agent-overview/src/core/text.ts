const TITLE_LIMIT = 300;
const UNTITLED = 'Bez názvu';

export const nameOf = (...candidates: readonly (string | null | undefined)[]): string | null =>
  candidates
    .map((candidate) => candidate?.trim() ?? '')
    .find((candidate) => candidate !== '')
    ?.slice(0, TITLE_LIMIT) ?? null;

export const titleOf = (...candidates: readonly (string | null | undefined)[]): string =>
  nameOf(...candidates) ?? UNTITLED;

export const joinDetails = (details: readonly (string | null)[]): string | null => {
  const present = details.filter((detail) => detail !== null);
  return present.length === 0 ? null : present.join(' ');
};
