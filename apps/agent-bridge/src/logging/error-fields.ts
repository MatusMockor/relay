import type { LogFields } from './bridge-logger';

const errorCode = (error: Error): string | number | undefined => {
  if (!('code' in error)) {
    return undefined;
  }
  const { code } = error;
  if (typeof code === 'string' || typeof code === 'number') {
    return code;
  }
  return undefined;
};

export const errorFields = (error: unknown): Pick<LogFields, 'error' | 'errorCode'> => {
  if (!(error instanceof Error)) {
    return { error: 'unknown' };
  }
  const code = errorCode(error);
  if (code === undefined) {
    return { error: error.name };
  }
  return { error: error.name, errorCode: code };
};
