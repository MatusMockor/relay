export const settleWithin = <T>(work: Promise<T>, limitMs: number, fallback: T): Promise<T> =>
  new Promise<T>((resolve) => {
    const timer = setTimeout(() => {
      resolve(fallback);
    }, limitMs);
    const settle = (value: T): void => {
      clearTimeout(timer);
      resolve(value);
    };
    work.then(settle, () => {
      settle(fallback);
    });
  });
