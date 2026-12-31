import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

const EXCERPT = 24;

export interface LogSource {
  readonly name: string;
  readonly text: string;
}

export interface Forbidden {
  readonly secrets: readonly string[];
  readonly texts: readonly string[];
}

export const appLogs = async (profileDir: string): Promise<LogSource[]> => {
  const folder = join(profileDir, 'user-data', 'logs');
  const files = [
    join(profileDir, 'app.log'),
    ...(await readdir(folder)).map((name) => join(folder, name)),
  ];
  return Promise.all(files.map(async (name) => ({ name, text: await readFile(name, 'utf8') })));
};

export const leaksIn = (sources: readonly LogSource[], forbidden: Forbidden): string[] => {
  const excerpts = forbidden.texts.map((text) => text.slice(0, EXCERPT));
  return sources.flatMap(({ name, text }) => [
    ...forbidden.secrets
      .filter((secret) => text.includes(secret))
      .map((_secret, index) => `${name} contains a secret (${String(index + 1)})`),
    ...excerpts
      .filter((excerpt) => text.includes(excerpt))
      .map((excerpt) => `${name} contains a message: ${excerpt}`),
  ]);
};

const RELAY_PROBLEM = /^\[(?:warn|error|fatal)\].*(?:(?<=\{)\n[\s\S]*?^\})?/gm;
const APP_STATE = /^\[qa\] (.*)$/gm;

const stateAt = (text: string, index: number): string =>
  [...text.slice(0, index).matchAll(APP_STATE)].at(-1)?.[1] ?? 'unknown app';

export const loggedProblems = (sources: readonly LogSource[]): string[] =>
  sources
    .filter(({ name }) => name.endsWith('app.log'))
    .flatMap(({ text }) =>
      [...text.matchAll(RELAY_PROBLEM)].map(
        (match) => `${stateAt(text, match.index)}: ${match[0]}`,
      ),
    );
