import { foldText } from '@relay/client';

export interface FilterOption {
  readonly value: string;
  readonly label: string;
  readonly description: string | null;
}

const termsOf = (query: string): string[] =>
  foldText(query)
    .split(/\s+/)
    .filter((term) => term !== '');

export const filterOptions = (
  options: readonly FilterOption[],
  query: string,
): readonly FilterOption[] => {
  const terms = termsOf(query);
  return options.filter(({ label, description }) => {
    const text = foldText(`${label} ${description ?? ''}`);
    return terms.every((term) => text.includes(term));
  });
};
