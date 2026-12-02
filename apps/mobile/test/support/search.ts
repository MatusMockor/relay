import type { MailClient, ThreadListParams } from '@relay/client';
import type { AccountId, ThreadSummary } from '@relay/shared';
import { act, fireEvent, screen } from '@testing-library/react';
import { expect, vi } from 'vitest';
import { advance } from './composer';
import { rowSubjects, subjectsOf } from './mail-list';
import { renderMobile, type TestDependencies } from './render-mobile';

export const SEARCH_DELAY_MS = 200;
export const NOTHING_FOUND = 'Nič sme nenašli';

export const isSearch = ({ q }: ThreadListParams): boolean => q !== undefined;

export const isEverywhere = ({ everywhere }: ThreadListParams): boolean => everywhere === true;

export const searchParams = (q: string, accountId?: AccountId): ThreadListParams => ({
  view: 'inbox',
  everywhere: true,
  q,
  ...(accountId === undefined ? {} : { accountId }),
});

export const findThreads = async (
  client: Pick<MailClient, 'listThreads'>,
  q: string,
  accountId?: AccountId,
): Promise<ThreadSummary[]> => {
  const { items } = await client.listThreads({ ...searchParams(q, accountId), limit: 200 });
  expect(items.length).toBeGreaterThan(0);
  return structuredClone(items);
};

export const searchPanel = (): HTMLElement => screen.getByRole('tabpanel', { name: 'Hľadať' });

export const searchField = (): HTMLInputElement =>
  screen.getByRole<HTMLInputElement>('searchbox', { name: 'Hľadať v pošte' });

export const typeSearch = (text: string): void => {
  fireEvent.change(searchField(), { target: { value: text } });
};

export const settle = (): Promise<void> => advance(20);

export const searchFor = async (text: string): Promise<void> => {
  typeSearch(text);
  await advance(SEARCH_DELAY_MS);
  await settle();
};

export const searchWithFakeClock = async (text: string): Promise<void> => {
  vi.useFakeTimers();
  await searchFor(text);
  vi.useRealTimers();
};

export const expectFound = (threads: readonly ThreadSummary[]): void => {
  expect(threads.length).toBeGreaterThan(0);
  expect(rowSubjects()).toEqual(subjectsOf(threads));
};

export const renderSearch = async (overrides: Partial<TestDependencies> = {}) => {
  vi.useFakeTimers();
  const mobile = renderMobile(overrides);
  await settle();
  act(() => {
    fireEvent.click(screen.getByRole('tab', { name: 'Hľadať' }), { detail: 0 });
  });
  expect(searchPanel().querySelector('input[type="search"]')).toBe(searchField());
  return mobile;
};
