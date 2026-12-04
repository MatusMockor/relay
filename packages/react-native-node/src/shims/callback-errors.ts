export type CallbackErrorReporter = (error: unknown) => void;

type Callback = (...args: unknown[]) => void;

const describeError = (error: unknown): string => {
  if (!(error instanceof Error)) {
    return String(error);
  }
  return error.stack ?? `${error.name}: ${error.message}`;
};

export const callbackErrorLine = (error: unknown): string =>
  `Uncaught error in a worker callback: ${describeError(error)}`;

export const consoleReporter: CallbackErrorReporter = (error) => {
  console.error(callbackErrorLine(error));
};

let reporter: CallbackErrorReporter = consoleReporter;

export const reportCallbackErrorsTo = (next: CallbackErrorReporter): void => {
  reporter = next;
};

export const runGuarded = (
  callback: Callback,
  args: readonly unknown[],
  report: CallbackErrorReporter = (error) => {
    reporter(error);
  },
): void => {
  try {
    callback(...args);
  } catch (error) {
    report(error);
  }
};
