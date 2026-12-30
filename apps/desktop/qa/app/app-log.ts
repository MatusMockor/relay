import { createWriteStream } from 'node:fs';
import type { ElectronApplication } from 'playwright';

export interface AppLogCapture {
  markClosing(): void;
  close(): Promise<void>;
}

export const captureAppLog = (
  electron: ElectronApplication,
  logFile: string,
  echo: boolean,
  appDir: string,
): AppLogCapture => {
  const sink = createWriteStream(logFile, { flags: 'a' });
  const mark = (state: string): void => {
    sink.write(`\n[qa] ${state} ${appDir}\n`);
  };
  mark('running');
  const forward = (prefix: string) => (chunk: Buffer) => {
    sink.write(chunk);
    if (echo) {
      process.stderr.write(`${prefix}${chunk.toString('utf8')}`);
    }
  };
  electron.process().stdout?.on('data', forward('[app] '));
  electron.process().stderr?.on('data', forward('[app:err] '));
  return {
    markClosing: () => {
      mark('closing');
    },
    close: () =>
      new Promise((resolve) => {
        sink.end(resolve);
      }),
  };
};
