import type { Series } from './series-store';
import type { SeriesSummary } from './series-model';

const FEW = 4;

export const addedText = (count: number): string => {
  if (count === 1) {
    return 'Pribudla 1';
  }
  return count <= FEW ? `Pribudli ${String(count)}` : `Pribudlo ${String(count)}`;
};

export const placeText = ({ items, current }: Series): string =>
  `${String(items.findIndex(({ key }) => key === current) + 1)} z ${String(items.length)}`;

export const summaryText = ({ solved, skipped, gone }: SeriesSummary): string =>
  [
    `Vybavené ${String(solved)}`,
    `preskočené ${String(skipped)}`,
    ...(gone === 0 ? [] : [`medzitým vyriešené ${String(gone)}`]),
  ].join(', ');

export const nextText = (count: number): string => `Ďalšia čakajúca (${String(count)})`;
