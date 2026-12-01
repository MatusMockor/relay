import { useClient } from '@relay/client/react';
import { onlineManager, useMutation, useQuery } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { AppProviders } from '../src/composition/AppProviders';
import { testDependencies, testQueryClient } from './support/render-mobile';

const wasOnline = onlineManager.isOnline();

beforeEach(() => {
  onlineManager.setOnline(false);
});

afterEach(() => {
  onlineManager.setOnline(wasOnline);
});

const useProbe = () => {
  const client = useClient();
  return {
    query: useQuery({ queryKey: ['probe'], queryFn: () => client.listAccounts() }),
    mutation: useMutation({ mutationFn: () => client.getSettings() }),
  };
};

it('runs queries and mutations while the phone is offline', async () => {
  const dependencies = testDependencies();
  const queryClient = testQueryClient();
  const { result } = renderHook(useProbe, {
    wrapper: ({ children }: { readonly children: ReactNode }) => (
      <AppProviders dependencies={dependencies} queryClient={queryClient}>
        {children}
      </AppProviders>
    ),
  });
  act(() => {
    result.current.mutation.mutate();
  });
  await waitFor(() => {
    expect(result.current.query.status).toBe('success');
    expect(result.current.mutation.status).toBe('success');
  });
  expect(result.current.query.data?.length).toBeGreaterThan(0);
});
