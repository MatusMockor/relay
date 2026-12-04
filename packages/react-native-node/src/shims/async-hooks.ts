const isThenable = (value: unknown): value is Promise<unknown> =>
  typeof value === 'object' &&
  value !== null &&
  typeof (value as { then?: unknown }).then === 'function';

const OVERLAPPING_RUN =
  'AsyncLocalStorage cannot run overlapping asynchronous contexts on this runtime';

export class AsyncLocalStorage<Store> {
  private store: Store | undefined = undefined;
  private pendingAsyncRuns = 0;

  getStore(): Store | undefined {
    return this.store;
  }

  run<Result, Args extends unknown[]>(
    store: Store,
    callback: (...args: Args) => Result,
    ...args: Args
  ): Result {
    if (this.pendingAsyncRuns > 0) {
      throw new Error(OVERLAPPING_RUN);
    }
    const previous = this.store;
    this.store = store;
    const restore = (): void => {
      this.store = previous;
    };
    try {
      const result = callback(...args);
      if (isThenable(result)) {
        this.pendingAsyncRuns += 1;
        return result.finally(() => {
          this.pendingAsyncRuns -= 1;
          restore();
        }) as Result;
      }
      restore();
      return result;
    } catch (error) {
      restore();
      throw error;
    }
  }
}

export default { AsyncLocalStorage };
