export const RESOLVED = 'resolved';

export const rejectionOf = (promise: Promise<unknown>): Promise<unknown> =>
  promise.then(
    () => RESOLVED,
    (error: unknown) => error,
  );
