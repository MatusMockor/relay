import type { z } from 'zod';
import { E2E_BUNDLE_IDENTIFIER } from '../../app-variant';

export type ExtraWarning = (line: string) => void;

export interface E2eExtraRequest<T> {
  readonly key: string;
  readonly label: string;
  readonly schema: z.ZodType<T>;
}

export const warnOnConsole: ExtraWarning = (line) => {
  console.warn(line);
};

const hasExtraKey = (extra: unknown, key: string): boolean =>
  typeof extra === 'object' && extra !== null && Reflect.get(extra, key) !== undefined;

export const e2eExtraOf = <T>(
  extra: unknown,
  nativeBundleIdentifier: string | undefined,
  request: E2eExtraRequest<T>,
  warn: ExtraWarning,
): T | undefined => {
  if (!hasExtraKey(extra, request.key)) {
    return undefined;
  }
  const ignoring = `Ignoring the e2e ${request.label} configuration`;
  if (nativeBundleIdentifier !== E2E_BUNDLE_IDENTIFIER) {
    warn(`${ignoring}: ${String(nativeBundleIdentifier)} is not the e2e build`);
    return undefined;
  }
  const parsed = request.schema.safeParse(extra);
  if (!parsed.success) {
    warn(`${ignoring}: ${parsed.error.message}`);
    return undefined;
  }
  return parsed.data;
};
