import type { ToastStore } from '@relay/client/mobile';
import type { ThreadActionInput } from '@relay/client/react';
import { subjectWithKeyOf } from '@relay/client/mobile';
import type { ThreadAction, ThreadSummary } from '@relay/shared';
import type { Mutation, QueryClient } from '@tanstack/react-query';
import { act, waitFor } from '@testing-library/react';
import { expect } from 'vitest';

type ActionType = ThreadAction['type'];

const typeOf = ({ state }: Mutation): ActionType =>
  (state.variables as ThreadActionInput).action.type;

export const submittedTypes = (queryClient: QueryClient): ActionType[] =>
  queryClient.getMutationCache().getAll().map(typeOf);

export const expectFinished = async (
  queryClient: QueryClient,
  types: readonly ActionType[],
): Promise<void> => {
  await waitFor(() => {
    expect(submittedTypes(queryClient)).toEqual(types);
    expect(queryClient.isMutating()).toBe(0);
  });
  expect(submittedTypes(queryClient)).toEqual(types);
};

export const toastTexts = (toasts: ToastStore): string[] =>
  toasts.toasts().map(({ message }) => message);

export const toastText = (toasts: ToastStore): string | null =>
  toasts.toasts().at(-1)?.message ?? null;

export const expectToast = async (toasts: ToastStore, text: string): Promise<void> => {
  await waitFor(() => {
    expect(toastText(toasts)).toBe(text);
  });
};

export const undoCards = (toasts: ToastStore) =>
  toasts.toasts().filter(({ action }) => action?.label === 'Späť');

export const hasUndo = (toasts: ToastStore): boolean => undoCards(toasts).length > 0;

const aboutOf = (thread: ThreadSummary): string => `, ${subjectWithKeyOf(thread)}`;

export const hasUndoOf = (toasts: ToastStore, thread: ThreadSummary): boolean =>
  undoCards(toasts).some(({ action }) => action?.about.endsWith(aboutOf(thread)) === true);

export const undo = (toasts: ToastStore): void => {
  const cards = undoCards(toasts);
  expect(cards).toHaveLength(1);
  act(() => {
    toasts.runAction(cards[0]?.id ?? 0);
  });
};

export const undoOf = (toasts: ToastStore, thread: ThreadSummary): void => {
  const card = undoCards(toasts).find(({ action }) => action?.about.endsWith(aboutOf(thread)));
  expect(card).toBeDefined();
  act(() => {
    toasts.runAction(card?.id ?? 0);
  });
};
