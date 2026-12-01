import type { ThreadActionInput } from '@relay/client/react';
import type { ThreadAction } from '@relay/shared';
import type { Mutation, QueryClient } from '@tanstack/react-query';
import { waitFor } from '@testing-library/react';
import { expect } from 'vitest';

type ActionType = ThreadAction['type'];

const typeOf = ({ state }: Mutation): ActionType =>
  (state.variables as ThreadActionInput).action.type;

const submittedTypes = (queryClient: QueryClient): ActionType[] =>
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

export const recordMutations = (queryClient: QueryClient): (() => string[]) => {
  const events: { readonly step: string; readonly mutation: Mutation }[] = [];
  queryClient.getMutationCache().subscribe((event) => {
    if (event.type === 'added') {
      events.push({ step: 'submitted', mutation: event.mutation as Mutation });
    }
    if (event.type === 'updated' && ['success', 'error'].includes(event.action.type)) {
      events.push({ step: 'finished', mutation: event.mutation as Mutation });
    }
  });
  return () => events.map(({ step, mutation }) => `${step} ${typeOf(mutation)}`);
};
