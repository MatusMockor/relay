import { readSettledSnapshot, useMarkRead, useThreadLoad } from '@relay/client/react';
import type { ThreadDetail, ThreadSummary } from '@relay/shared';
import { act, renderHook, waitFor } from '@testing-library/react';
import { expect, onTestFinished } from 'vitest';
import { UNREAD_TASK } from './task-completion-client';
import type { CompletionWorld } from './task-completion-world';

export interface OpenedThread {
  readonly thread: () => ThreadSummary;
  readonly close: () => void;
}

const ignore = (): void => undefined;

export const openThread = async ({
  wrapper,
  queryClient,
}: CompletionWorld): Promise<OpenedThread> => {
  const opened = renderHook(
    (): ThreadDetail | null => {
      const { data, isFetching } = useThreadLoad(UNREAD_TASK);
      useMarkRead(UNREAD_TASK, isFetching ? null : (data?.thread ?? null), ignore);
      return data ?? null;
    },
    { wrapper },
  );
  const state = { open: true };
  const close = (): void => {
    if (!state.open) {
      return;
    }
    state.open = false;
    act(() => {
      opened.unmount();
    });
  };
  onTestFinished(close);
  await waitFor(() => {
    expect(opened.result.current).not.toBeNull();
  });
  return {
    thread: () => {
      const detail = opened.result.current;
      expect(detail).not.toBeNull();
      return readSettledSnapshot(queryClient, (detail as ThreadDetail).thread);
    },
    close,
  };
};
