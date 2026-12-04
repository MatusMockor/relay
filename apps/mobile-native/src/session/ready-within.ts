export const readyWithin = (ready: Promise<void>, timeoutMs: number): Promise<void> =>
  new Promise<void>((resolve, reject) => {
    const timeout = setTimeout(() => {
      reject(new Error(`The core did not report ready within ${timeoutMs} ms`));
    }, timeoutMs);
    ready.then(
      () => {
        clearTimeout(timeout);
        resolve();
      },
      (error: unknown) => {
        clearTimeout(timeout);
        reject(error instanceof Error ? error : new Error(String(error)));
      },
    );
  });
