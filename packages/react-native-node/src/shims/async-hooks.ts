const isThenable = (value: unknown): value is Promise<unknown> =>
  typeof value === 'object' &&
  value !== null &&
  typeof (value as { then?: unknown }).then === 'function';

export class AsyncLocalStorage<Store> {
  private store: Store | undefined = undefined;

  getStore(): Store | undefined {
    return this.store;
  }

  run<Result, Args extends unknown[]>(
    store: Store,
    callback: (...args: Args) => Result,
    ...args: Args
  ): Result {
    const previous = this.store;
    this.store = store;
    const restore = (): void => {
      this.store = previous;
    };
    try {
      const result = callback(...args);
      if (isThenable(result)) {
        return result.finally(restore) as Result;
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
