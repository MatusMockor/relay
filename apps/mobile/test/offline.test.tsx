import { useClient } from '@relay/client/react';
import { onlineManager, useMutation, useQuery } from '@tanstack/react-query';
import { act, fireEvent, renderHook, screen, waitFor, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { AppProviders } from '../src/composition/AppProviders';
import {
  advance,
  openReply,
  send,
  SENT_TOAST,
  toastText,
  UNDO_MS,
  write,
} from './support/composer';
import { expectRows } from './support/mail-list';
import { recordNetwork } from './support/network-recorder';
import { renderMobile, testDependencies, testQueryClient } from './support/render-mobile';
import { findThreads, searchWithFakeClock } from './support/search';
import { actionClient } from './support/action-client';
import { sendRecorder } from './support/send-recorder';
import { rowOf } from './support/swipe';
import { check, listTaskThreads, panel, taskRows } from './support/tasks';
import { barLabels, layer } from './support/thread-screen';

const wasOnline = onlineManager.isOnline();

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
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
  onlineManager.setOnline(false);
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

it('uses no network', async () => {
  onlineManager.setOnline(true);
  const globals = [fetch, XMLHttpRequest, WebSocket];
  const { requests } = recordNetwork();
  await expect(fetch('https://relay.invalid/a')).rejects.toBeInstanceOf(TypeError);
  const request = new XMLHttpRequest();
  request.open('GET', 'https://relay.invalid/b');
  request.send();
  expect(new WebSocket('wss://relay.invalid/c')).toBeDefined();
  expect(requests).toEqual([
    'fetch https://relay.invalid/a',
    'XMLHttpRequest https://relay.invalid/b',
    'XMLHttpRequest send',
    'WebSocket wss://relay.invalid/c',
  ]);
  requests.length = 0;

  const recorder = sendRecorder();
  const { base, client, types } = actionClient({ outbox: recorder.outbox });
  const { items } = await base.listThreads({ view: 'inbox' });
  const tasks = await listTaskThreads(base);
  renderMobile({ client, undoSendMs: UNDO_MS });
  await expectRows(items);
  fireEvent.click(screen.getByRole('tab', { name: 'Úlohy' }));
  await waitFor(() => {
    expect(taskRows()).toHaveLength(tasks.length);
  });
  check(tasks[0]);
  await waitFor(() => {
    expect(types()).toEqual(['done']);
    expect(taskRows()).toHaveLength(tasks.length - 1);
  });
  expect(panel().querySelectorAll('.m-task-check:disabled')).toHaveLength(0);

  fireEvent.click(screen.getByRole('tab', { name: 'Hľadať' }));
  await searchWithFakeClock('web');
  const found = await findThreads(base, 'web');
  await expectRows(found);
  fireEvent.click(rowOf(found[0]));
  await within(layer()).findByRole('heading', { level: 1 });
  await waitFor(() => {
    expect(barLabels()).toContain('Odpovedať');
  });
  openReply();
  write('Text', 'Vďaka, ozvem sa.');
  vi.useFakeTimers();
  send();
  expect(toastText()).toBe(SENT_TOAST);
  await advance(UNDO_MS);
  expect(recorder.drafts().map(({ body }) => body)).toEqual(['Vďaka, ozvem sa.']);
  expect(types()).toContain('archive');
  expect(onlineManager.isOnline()).toBe(true);
  expect(requests).toEqual([]);

  vi.unstubAllGlobals();
  expect([fetch, XMLHttpRequest, WebSocket]).toEqual(globals);
});
