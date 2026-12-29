import { describe, expect, it } from 'vitest';
import {
  MAX_OPTIONS,
  optionPage,
  pageOfIndex,
  pageValue,
  parsePageValue,
  type OptionPage,
} from '../../src/discord/picker/paging';

const items = (count: number): number[] => Array.from({ length: count }, (_, index) => index);

describe('option paging', () => {
  it('keeps up to 25 options on one page', () => {
    expect(optionPage(items(25), 3)).toEqual({ items: items(25), previous: null, next: null });
  });

  it.each([26, 47, 48, 70, 71, 200])('shows all %i options exactly once within limits', (count) => {
    const seen: number[] = [];
    let page: number | null = 0;
    while (page !== null) {
      const current: OptionPage<number> = optionPage(items(count), page);
      const links = [current.previous, current.next].filter((link) => link !== null);
      expect(current.items.length + links.length).toBeLessThanOrEqual(MAX_OPTIONS);
      expect(current.items.length).toBeGreaterThan(0);
      expect(current.items.every((index) => pageOfIndex(index) === page)).toBe(true);
      seen.push(...current.items);
      page = current.next;
    }
    expect(seen).toEqual(items(count));
  });

  it('stays inside the list for a page that no longer exists', () => {
    expect(optionPage(items(30), 9)).toEqual(optionPage(items(30), 1));
  });

  it('reads back only its own page values', () => {
    expect(parsePageValue(pageValue(2))).toBe(2);
    expect(parsePageValue('check')).toBeNull();
    expect(parsePageValue('page:-1')).toBeNull();
  });
});
