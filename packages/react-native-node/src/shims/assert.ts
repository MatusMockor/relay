class AssertionError extends Error {
  override name = 'AssertionError';
}

const fail = (message: string | undefined, fallback: string): never => {
  throw new AssertionError(message ?? fallback);
};

export const ok = (value: unknown, message?: string): void => {
  if (!value) {
    fail(message, 'The expression evaluated to a falsy value');
  }
};

export const equal = (actual: unknown, expected: unknown, message?: string): void => {
  if (actual != expected) {
    fail(message, `${String(actual)} == ${String(expected)}`);
  }
};

export const strictEqual = (actual: unknown, expected: unknown, message?: string): void => {
  if (!Object.is(actual, expected)) {
    fail(message, `${String(actual)} === ${String(expected)}`);
  }
};

const assert = Object.assign(
  (value: unknown, message?: string): void => {
    ok(value, message);
  },
  {
    ok,
    equal,
    strictEqual,
    AssertionError,
  },
);

export { AssertionError };

export default assert;
