import type { IpcErrorReporter } from './invoke-router';

export const safeReporter =
  (report: IpcErrorReporter): IpcErrorReporter =>
  (channel, error) => {
    try {
      report(channel, error);
    } catch {
      return;
    }
  };
