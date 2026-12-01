import { act, createEvent, fireEvent, renderHook, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useSearchText } from '../src/search/use-search-text';
import { useMobileUi } from '../src/state/mobile-ui-store';
import { advance } from './support/composer';
import { heldBy, hold, listClient } from './support/list-clients';
import { rows, tap } from './support/mail-list';
import {
  expectFound,
  findThreads,
  isSearch,
  renderSearch,
  SEARCH_DELAY_MS,
  searchField,
  searchFor,
  searchPanel,
  settle,
  typeSearch,
} from './support/search';
import { pointerClick, rowOf } from './support/swipe';

const focusSearch = (): void => {
  act(() => {
    searchField().focus();
  });
  expect(document.activeElement).toBe(searchField());
};

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('search text', () => {
  it('gives the trimmed text 200 ms after the last change', async () => {
    const { result } = renderHook(useSearchText);
    const write = (text: string) => {
      act(() => {
        result.current.setText(text);
      });
      expect(result.current.text).toBe(text);
    };
    expect(result.current).toMatchObject({ text: '', query: null });
    expect(vi.getTimerCount()).toBe(0);
    write(' w');
    await advance(SEARCH_DELAY_MS - 1);
    write(' web ');
    await advance(SEARCH_DELAY_MS - 1);
    expect(result.current.query).toBeNull();
    await advance(1);
    expect(result.current.query).toBe('web');
    write('web  ');
    expect(result.current.query).toBe('web');
    expect(vi.getTimerCount()).toBe(0);
    write('webu');
    await advance(SEARCH_DELAY_MS - 1);
    write('webu ');
    await advance(SEARCH_DELAY_MS - 1);
    expect(result.current.query).toBeNull();
    await advance(1);
    expect(result.current.query).toBe('webu');
    write('  ');
    expect(result.current.query).toBeNull();
    await advance(SEARCH_DELAY_MS);
    expect(result.current.query).toBeNull();
  });

  it('sends one request for the last text only', async () => {
    const { base, client, calls } = listClient();
    await renderSearch({ client });
    for (const text of ['f', 'fa', 'fak', 'faktúra']) {
      typeSearch(text);
      await advance(SEARCH_DELAY_MS - 1);
    }
    expect(calls.filter(isSearch)).toEqual([]);
    await advance(1);
    await settle();
    expect(calls.filter(isSearch).map(({ q }) => q)).toEqual(['faktúra']);
    expectFound(await findThreads(base, 'faktúra'));
  });
});

describe('search results and older queries', () => {
  it('hides older results as soon as the text changes', async () => {
    const { base, client } = listClient();
    await renderSearch({ client });
    await searchFor('web');
    expectFound(await findThreads(base, 'web'));
    typeSearch('faktúra');
    expect(rows()).toEqual([]);
    await advance(SEARCH_DELAY_MS - 1);
    expect(rows()).toEqual([]);
    await advance(1);
    await settle();
    expectFound(await findThreads(base, 'faktúra'));
    typeSearch('');
    expect(rows()).toEqual([]);
  });

  it('never shows a slow older answer', async () => {
    const slow = hold();
    const { base, client, calls } = listClient(heldBy(slow, ({ q }) => q === 'web'));
    await renderSearch({ client });
    await searchFor('web');
    expect(within(searchPanel()).getByRole('status').textContent).toBe('Načítavam konverzácie…');
    await searchFor('faktúra');
    const found = await findThreads(base, 'faktúra');
    expectFound(found);
    slow.release();
    await settle();
    expect(calls.filter(isSearch).map(({ q }) => q)).toEqual(['web', 'faktúra']);
    expectFound(found);
  });
});

describe('search field', () => {
  it('is a native search field for the iOS keyboard, outside any form', async () => {
    await renderSearch();
    const field = searchField();
    expect(field.form).toBeNull();
    expect(
      ['type', 'enterkeyhint', 'autocapitalize', 'autocomplete', 'autocorrect', 'spellcheck'].map(
        (name) => field.getAttribute(name),
      ),
    ).toEqual(['search', 'search', 'none', 'off', 'off', 'false']);
    expect(screen.queryByRole('button', { name: 'Vymazať hľadanie' })).toBeNull();
  });

  it('clears the text and returns to the field', async () => {
    const { client, calls } = listClient();
    await renderSearch({ client });
    await searchFor('web');
    expect(rows().length).toBeGreaterThan(0);
    const before = calls.filter(isSearch).length;
    const clear = screen.getByRole('button', { name: 'Vymazať hľadanie' });
    expect(clear.getAttribute('type')).toBe('button');
    act(() => {
      clear.focus();
    });
    tap('Vymazať hľadanie');
    expect(searchField().value).toBe('');
    expect(document.activeElement).toBe(searchField());
    expect(screen.queryByRole('button', { name: 'Vymazať hľadanie' })).toBeNull();
    expect(rows()).toEqual([]);
    await advance(SEARCH_DELAY_MS);
    await settle();
    expect(calls.filter(isSearch)).toHaveLength(before);
  });

  it('closes the keyboard with the search key, but not while text is being composed', async () => {
    await renderSearch();
    await searchFor('web');
    focusSearch();
    fireEvent.keyDown(searchField(), { key: 'a' });
    fireEvent.keyDown(searchField(), { key: 'Enter', isComposing: true });
    expect(document.activeElement).toBe(searchField());
    const enter = createEvent.keyDown(searchField(), { key: 'Enter' });
    fireEvent(searchField(), enter);
    expect(document.activeElement).toBe(document.body);
    expect(searchField().value).toBe('web');
    expect(rows().length).toBeGreaterThan(0);
  });

  it('closes the keyboard when a result opens', async () => {
    const { base, client } = listClient();
    await renderSearch({ client });
    await searchFor('web');
    const [first] = await findThreads(base, 'web');
    focusSearch();
    const blurred = vi.fn();
    searchField().addEventListener('blur', () => {
      blurred(useMobileUi.getState().opened);
    });
    fireEvent.pointerDown(rowOf(first));
    pointerClick(rowOf(first));
    expect(blurred.mock.calls).toEqual([[null]]);
    expect(useMobileUi.getState().opened).toEqual({ threadId: first?.id, origin: 'search' });
  });
});
