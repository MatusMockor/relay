import type { ConsoleMessage, Page } from 'playwright';

const NOTED: readonly string[] = ['error', 'warning'];

export interface ConsoleWatch {
  readonly problems: readonly string[];
  readonly everything: readonly string[];
}

export const watchConsole = (page: Page): ConsoleWatch => {
  const problems: string[] = [];
  const everything: string[] = [];
  page.on('console', (message: ConsoleMessage) => {
    const line = `${message.type()}: ${message.text()} (${message.location().url})`;
    everything.push(line);
    if (NOTED.includes(message.type())) {
      problems.push(line);
    }
  });
  page.on('pageerror', (error) => {
    everything.push(`pageerror: ${error.message}`);
    problems.push(`pageerror: ${error.message}`);
  });
  return { problems, everything };
};
