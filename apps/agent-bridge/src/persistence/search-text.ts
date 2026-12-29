const DIACRITICS = /\p{M}+/gu;
const SEPARATORS = /[^\p{L}\p{N}]+/gu;

export const toSearchText = (text: string): string =>
  text.normalize('NFKD').replace(DIACRITICS, '').toLowerCase().replace(SEPARATORS, ' ').trim();

export const toSearchTerms = (query: string): string[] => [
  ...new Set(
    toSearchText(query)
      .split(' ')
      .filter((term) => term !== ''),
  ),
];
