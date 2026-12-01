import { within } from '@testing-library/react';
import { expect } from 'vitest';

const CONTROLS = 'a, button, input, select, textarea, summary, iframe, [role="button"]';
const ROLES = ['button', 'tab', 'link', 'textbox', 'searchbox', 'combobox'];

const namesIn = (surface: HTMLElement): ReadonlyMap<Element, string> => {
  const names = new Map<Element, string>();
  const record = (name: string, element: Element): boolean => {
    names.set(element, name.trim());
    return true;
  };
  ROLES.forEach((role) => {
    within(surface).queryAllByRole(role, { name: record });
  });
  surface.querySelectorAll('iframe').forEach((frame) => {
    names.set(frame, frame.title.trim());
  });
  return names;
};

const controlsIn = (surface: HTMLElement): Element[] => [...surface.querySelectorAll(CONTROLS)];

export const inactiveParts = (surface: HTMLElement): string[] =>
  [surface, ...controlsIn(surface)]
    .filter((part) => part.closest('[inert], [hidden]') !== null)
    .map(({ outerHTML }) => outerHTML);

export const unnamedControls = (surface: HTMLElement): string[] => {
  const names = namesIn(surface);
  return controlsIn(surface)
    .filter((control) => (names.get(control) ?? '') === '')
    .map(({ outerHTML }) => outerHTML);
};

export const expectNamed = (surface: HTMLElement, expected: readonly (string | RegExp)[]): void => {
  expect(inactiveParts(surface)).toEqual([]);
  const shown = [...namesIn(surface).values()];
  expected.forEach((name) => {
    expect(shown).toContainEqual(
      typeof name === 'string' ? name : (expect.stringMatching(name) as string),
    );
  });
  expect(expected.length).toBeGreaterThan(0);
  expect(controlsIn(surface).length).toBeGreaterThanOrEqual(expected.length);
  expect(unnamedControls(surface)).toEqual([]);
};
