export interface RefreshTasksNative {
  readonly calls: string[];
  pending: unknown;
  finishAnswer: unknown;
  scheduleAnswer: unknown;
  readonly takePendingRefresh: () => unknown;
  readonly finishRefresh: (id: string, success: boolean) => Promise<unknown>;
  readonly scheduleRefresh: (minutes: number) => Promise<unknown>;
  readonly addListener: (event: string) => void;
  readonly removeListeners: (count: number) => void;
}

export const refreshTasksNative = (): RefreshTasksNative => {
  const native: RefreshTasksNative = {
    calls: [],
    pending: null,
    finishAnswer: true,
    scheduleAnswer: 'scheduled',
    takePendingRefresh: () => {
      native.calls.push('takePendingRefresh');
      return native.pending;
    },
    finishRefresh: (id, success) => {
      native.calls.push(`finish ${id} ${String(success)}`);
      return Promise.resolve(native.finishAnswer);
    },
    scheduleRefresh: (minutes) => {
      native.calls.push(`schedule ${String(minutes)}`);
      return Promise.resolve(native.scheduleAnswer);
    },
    addListener: (event) => {
      native.calls.push(`listen ${event}`);
    },
    removeListeners: (count) => {
      native.calls.push(`unlisten ${String(count)}`);
    },
  };
  return native;
};
