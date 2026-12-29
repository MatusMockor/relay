import { isDeepStrictEqual, parseEnv } from 'node:util';
import { ConfigurationError } from '../config/configuration-error';

export type EnvEdits = ReadonlyMap<string, string | null>;

const ASSIGNMENT = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=/;
const PLAIN_VALUE = /^[\w./:@+-]+$/;
const QUOTES = ["'", '`', '"'] as const;

const quoted = (value: string): string => {
  if (PLAIN_VALUE.test(value)) {
    return value;
  }
  const quote = QUOTES.find((candidate) => !value.includes(candidate)) ?? "'";
  return `${quote}${value}${quote}`;
};

const assignment = (name: string, value: string): string => `${name}=${quoted(value)}`;

const editLines = (lines: readonly string[], edits: EnvEdits): string[] => {
  const pending = new Map(edits);
  const edited = lines.flatMap((line) => {
    const name = ASSIGNMENT.exec(line)?.[1];
    if (name === undefined || !edits.has(name)) {
      return [line];
    }
    const value = pending.get(name) ?? null;
    pending.delete(name);
    return value === null ? [] : [assignment(name, value)];
  });
  const added = [...pending].flatMap(([name, value]) =>
    value === null ? [] : [assignment(name, value)],
  );
  return [...edited, ...added];
};

const expectedValues = (content: string, edits: EnvEdits): Record<string, unknown> => {
  const values = new Map<string, unknown>([...Object.entries(parseEnv(content)), ...edits]);
  return Object.fromEntries([...values].filter(([, value]) => value !== null));
};

export const editEnvText = (content: string, edits: EnvEdits): string => {
  const body = content.trimEnd();
  const lines = body === '' ? [] : body.split(/\r?\n/);
  const edited = `${editLines(lines, edits).join('\n')}\n`;
  if (!isDeepStrictEqual({ ...parseEnv(edited) }, expectedValues(content, edits))) {
    throw new ConfigurationError(
      'Súbor s nastavením sa nedá bezpečne upraviť. Uprav ho ručne podľa README.',
    );
  }
  return edited;
};
