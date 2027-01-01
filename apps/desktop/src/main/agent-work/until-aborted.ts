export class WorkInterruptedError extends Error {
  constructor() {
    super('The work with an agent was interrupted');
    this.name = 'WorkInterruptedError';
  }
}

export const untilAborted = async <Result>(
  signal: AbortSignal,
  work: () => Promise<Result>,
): Promise<Result> => {
  if (signal.aborted) {
    throw new WorkInterruptedError();
  }
  let stop = (): void => undefined;
  const interrupted = new Promise<never>((_resolve, reject) => {
    stop = () => {
      reject(new WorkInterruptedError());
    };
    signal.addEventListener('abort', stop, { once: true });
  });
  try {
    return await Promise.race([work(), interrupted]);
  } finally {
    signal.removeEventListener('abort', stop);
  }
};
