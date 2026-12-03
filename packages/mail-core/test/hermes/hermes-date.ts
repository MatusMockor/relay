import { vi } from 'vitest';

const ISO_8601 = /^\d{4}-\d{2}-\d{2}(T[\d:.]+(Z|[+-]\d{2}:\d{2})?)?$/;

const NativeDate = Date;

const isNonIsoString = (args: readonly unknown[]): boolean =>
  args.length === 1 && typeof args[0] === 'string' && !ISO_8601.test(args[0]);

const nativeTime = (args: readonly unknown[]): number =>
  (Reflect.construct(NativeDate, args) as Date).getTime();

export class HermesDate extends NativeDate {
  constructor(...args: unknown[]) {
    super(isNonIsoString(args) ? Number.NaN : nativeTime(args));
  }
}

export const stubHermes = (): void => {
  vi.stubGlobal('Date', HermesDate);
  vi.stubGlobal('HermesInternal', {});
};
