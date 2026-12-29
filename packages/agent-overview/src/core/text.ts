const TITLE_LIMIT = 300;
const UNTITLED = 'Bez názvu';

export const titleOf = (...candidates: readonly (string | null | undefined)[]): string =>
  candidates
    .map((candidate) => candidate?.trim() ?? '')
    .find((candidate) => candidate !== '')
    ?.slice(0, TITLE_LIMIT) ?? UNTITLED;

export const joinDetails = (details: readonly (string | null)[]): string | null => {
  const present = details.filter((detail) => detail !== null);
  return present.length === 0 ? null : present.join(' ');
};
