import { type ThreadActionId, type ThreadActionOrigin, threadActions } from '@relay/client/mobile';
import {
  readSettledSnapshot,
  useMarkRead,
  useOwnEmails,
  useThreadLoad,
} from '@relay/client/react';
import type { ThreadDetail, ThreadSummary } from '@relay/shared';
import { act, renderHook, waitFor } from '@testing-library/react';
import { expect, onTestFinished } from 'vitest';
import { UNREAD_TASK } from './task-completion-client';
import type { CompletionWorld } from './task-completion-world';

export interface OpenedThread {
  readonly thread: () => ThreadSummary;
  readonly actions: (origin: ThreadActionOrigin) => readonly ThreadActionId[];
  readonly close: () => void;
}

interface OpenedView {
  readonly detail: ThreadDetail | null;
  readonly emails: ReadonlySet<string> | null;
}

const ignore = (): void => undefined;

export const openThread = async ({
  wrapper,
  queryClient,
}: CompletionWorld): Promise<OpenedThread> => {
  const opened = renderHook(
    (): OpenedView => {
      const { data, isFetching } = useThreadLoad(UNREAD_TASK);
      useMarkRead(UNREAD_TASK, isFetching ? null : (data?.thread ?? null), ignore);
      const own = useOwnEmails();
      return { detail: data ?? null, emails: own.ready ? own.emails : null };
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
    expect(opened.result.current.detail).not.toBeNull();
    expect(opened.result.current.emails).not.toBeNull();
  });
  const detail = (): ThreadDetail => {
    const current = opened.result.current.detail;
    expect(current).not.toBeNull();
    return current as ThreadDetail;
  };
  return {
    thread: () => readSettledSnapshot(queryClient, detail().thread),
    actions: (origin) =>
      threadActions(detail(), opened.result.current.emails ?? new Set<string>(), origin),
    close,
  };
};
