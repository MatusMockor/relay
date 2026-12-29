export const MAX_OPTIONS = 25;

const FIRST_PAGE_SIZE = MAX_OPTIONS - 1;
const NEXT_PAGE_SIZE = MAX_OPTIONS - 2;
const PAGE_VALUE = /^page:(\d{1,4})$/;

export interface OptionPage<Item> {
  items: Item[];
  previous: number | null;
  next: number | null;
}

const startOf = (page: number): number =>
  page === 0 ? 0 : FIRST_PAGE_SIZE + (page - 1) * NEXT_PAGE_SIZE;

export const pageOfIndex = (index: number): number =>
  index < FIRST_PAGE_SIZE ? 0 : 1 + Math.floor((index - FIRST_PAGE_SIZE) / NEXT_PAGE_SIZE);

export const optionPage = <Item>(items: readonly Item[], requested: number): OptionPage<Item> => {
  if (items.length <= MAX_OPTIONS) {
    return { items: [...items], previous: null, next: null };
  }
  const last = pageOfIndex(items.length - 1);
  const page = Math.min(Math.max(requested, 0), last);
  return {
    items: items.slice(startOf(page), startOf(page + 1)),
    previous: page === 0 ? null : page - 1,
    next: page === last ? null : page + 1,
  };
};

export const pageValue = (page: number): string => `page:${page}`;

export const parsePageValue = (value: string): number | null => {
  const page = PAGE_VALUE.exec(value)?.[1];
  return page === undefined ? null : Number(page);
};
