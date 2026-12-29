import { expect } from 'vitest';

interface Rendered {
  type: number;
  content?: string;
  custom_id?: string;
  label?: string;
  placeholder?: string;
  options?: { label: string; value: string; description?: string }[];
  components?: Rendered[];
}

const ACTION_ROW = 1;
const BUTTON = 2;
const MAX_COMPONENTS = 40;
const MAX_BUTTONS = 5;
const MAX_OPTIONS = 25;
const MAX_TEXT = 4000;
const MAX_LABEL = 80;
const MAX_SHORT_TEXT = 100;
const MAX_PLACEHOLDER = 150;

const flatten = (components: readonly Rendered[]): Rendered[] =>
  components.flatMap((component) => [component, ...flatten(component.components ?? [])]);

const lengthsOf = (texts: readonly (string | undefined)[]): number[] =>
  texts.map((text) => text?.length ?? 1);

const expectLengths = (name: string, texts: (string | undefined)[], limit: number): void => {
  const lengths = lengthsOf(texts);
  expect(Math.max(1, ...lengths), name).toBeLessThanOrEqual(limit);
  expect(Math.min(1, ...lengths), name).toBeGreaterThan(0);
};

export const componentCount = (components: readonly unknown[]): number =>
  flatten(components as Rendered[]).length;

export const expectWithinDiscordLimits = (components: readonly unknown[]): void => {
  const all = flatten(components as Rendered[]);
  const rows = all.filter(({ type }) => type === ACTION_ROW);
  const buttons = all.filter(({ type }) => type === BUTTON);
  const options = all.flatMap((component) => component.options ?? []);
  const ids = all.flatMap(({ custom_id: id }) => id ?? []);

  expect(all.length).toBeLessThanOrEqual(MAX_COMPONENTS);
  expect(all.map(({ content }) => content ?? '').join('').length).toBeLessThanOrEqual(MAX_TEXT);
  expect(new Set(ids).size).toBe(ids.length);
  for (const { components: children = [] } of rows) {
    expect(children.length).toBeGreaterThan(0);
    expect(children.length).toBeLessThanOrEqual(MAX_BUTTONS);
  }
  for (const { options: choices } of all.filter((component) => component.options !== undefined)) {
    expect(choices?.length).toBeLessThanOrEqual(MAX_OPTIONS);
    expect(new Set(choices?.map(({ value }) => value)).size).toBe(choices?.length);
  }
  expectLengths('custom ids', ids, MAX_SHORT_TEXT);
  expectLengths(
    'button labels',
    buttons.map(({ label }) => label),
    MAX_LABEL,
  );
  expectLengths(
    'placeholders',
    all.map(({ placeholder }) => placeholder),
    MAX_PLACEHOLDER,
  );
  expectLengths(
    'options',
    options.flatMap(({ label, value, description }) => [label, value, description]),
    MAX_SHORT_TEXT,
  );
};
