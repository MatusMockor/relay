// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import type { FilterOption } from '../src/features/launcher/picker/filter-options';
import { FilterSelect } from '../src/features/launcher/picker/FilterSelect';

const option = (value: string, label: string): FilterOption => ({
  value,
  label,
  description: null,
});
const WRITER = option('writer', 'Redaktor');
const TESTER = option('tester', 'Tester');
const NEWCOMER = option('analyst', 'Analytik');

const picks: string[] = [];

function Picker({ options }: { readonly options: readonly FilterOption[] }) {
  const [value, setValue] = useState<string | null>(null);
  return (
    <FilterSelect
      label="Agent"
      options={options}
      value={value}
      placeholder="Vyber agenta"
      emptyText="Žiadny agent"
      disabled={false}
      onChange={(picked) => {
        picks.push(picked);
        setValue(picked);
      }}
    />
  );
}

const field = () => screen.getByRole('combobox', { name: 'Agent' });

const press = (key: string): void => {
  act(() => {
    fireEvent.keyDown(field(), { key });
  });
};

const highlighted = (): (string | null)[] =>
  screen
    .getAllByRole('option')
    .filter((item) => item.getAttribute('aria-selected') === 'true')
    .map((item) => item.textContent);

const openWith = (query: string, ...options: readonly FilterOption[]) => {
  const view = render(<Picker options={options} />);
  act(() => {
    field().focus();
    fireEvent.click(field());
    fireEvent.change(field(), { target: { value: query } });
  });
  return {
    receive: (...next: readonly FilterOption[]): void => {
      view.rerender(<Picker options={next} />);
    },
  };
};

afterEach(() => {
  cleanup();
  picks.length = 0;
});

describe('a picker whose options change while it is open', () => {
  it.each([
    ['all options', ''],
    ['filtered options', 't'],
  ])('keeps the highlighted one among %s', (_, query) => {
    const { receive } = openWith(query, WRITER, TESTER);
    press('ArrowDown');
    expect(highlighted()).toEqual(['Tester']);
    receive(NEWCOMER, WRITER, TESTER);

    expect(highlighted()).toEqual(['Tester']);
    expect(field().getAttribute('aria-activedescendant')).toBe(
      screen.getByRole('option', { name: 'Tester' }).id,
    );
    press('Enter');
    expect(picks).toEqual(['tester']);
  });

  it('picks nothing with Enter when the highlighted one disappears', () => {
    const { receive } = openWith('', WRITER, TESTER, NEWCOMER);
    press('ArrowDown');
    receive(WRITER, NEWCOMER);
    press('Enter');

    expect(picks).toEqual([]);
    expect(highlighted()).toEqual([]);
    expect(field().getAttribute('aria-activedescendant')).toBeNull();
  });

  it.each([
    ['ArrowDown', 'writer'],
    ['ArrowUp', 'analyst'],
  ])('starts from the edge with %s after the highlighted one disappeared', (key, expected) => {
    const { receive } = openWith('', WRITER, TESTER, NEWCOMER);
    press('ArrowDown');
    receive(WRITER, NEWCOMER);
    press(key);
    press('Enter');

    expect(picks).toEqual([expected]);
  });
});
