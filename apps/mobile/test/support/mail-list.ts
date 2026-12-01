import { displaySubject, type ThreadSummary } from '@relay/shared';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { expect } from 'vitest';

const LIST = { name: 'Konverzácie' };

export const subjectOf = ({ jiraKey, subject }: ThreadSummary): string =>
  [jiraKey ?? '', displaySubject(subject, jiraKey)].join(' ').trim();

export const subjectsOf = (threads: readonly ThreadSummary[]): string[] => threads.map(subjectOf);

export const rows = (): HTMLElement[] => {
  const list = screen.queryByRole('list', LIST);
  return list === null ? [] : [...list.querySelectorAll<HTMLElement>('.m-row')];
};

export const rowSubjects = (): string[] =>
  rows().map((row) => row.querySelector('.m-row-subject')?.textContent ?? '');

export const listScroller = (): HTMLElement => {
  const scroller = screen.getByRole('list', LIST).closest<HTMLElement>('.m-list');
  expect(scroller).not.toBeNull();
  return scroller ?? document.body;
};

export const expectRows = async (threads: readonly ThreadSummary[]): Promise<void> => {
  expect(threads.length).toBeGreaterThan(0);
  await waitFor(() => {
    expect(rowSubjects()).toEqual(subjectsOf(threads));
  });
};

export const tap = (name: string | RegExp): void => {
  const control = screen.getByRole('button', { name });
  fireEvent.pointerDown(control);
  fireEvent.click(control, { detail: 1 });
};

export const splitButtons = (): HTMLElement[] =>
  within(screen.getByRole('group', { name: 'Záložky doručenej pošty' })).getAllByRole('button');

export const splitNames = (): string[] =>
  splitButtons().map((button) => button.querySelector('span')?.textContent ?? '');

export const selectedSplits = (): string[] =>
  splitButtons()
    .filter((button) => button.getAttribute('aria-pressed') === 'true')
    .map((button) => button.querySelector('span')?.textContent ?? '');
