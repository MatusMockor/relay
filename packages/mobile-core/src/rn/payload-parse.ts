import type { z } from 'zod';

export type PayloadParsing = { ok: true; value: unknown } | { ok: false; issues: string[] };

export type PayloadParse = (data: unknown) => PayloadParsing;

const MAX_LOGGED_ISSUES = 10;

const issuePath = (issue: z.core.$ZodIssue): string =>
  issue.path.length === 0 ? '(root)' : issue.path.map(String).join('.');

const safelyParsed = (schema: z.ZodType, data: unknown): z.ZodSafeParseResult<unknown> | null => {
  try {
    return schema.safeParse(data);
  } catch {
    return null;
  }
};

export const parseWith =
  (schema: z.ZodType): PayloadParse =>
  (data) => {
    const parsed = safelyParsed(schema, data);
    if (parsed === null) {
      return { ok: false, issues: ['(schema failed)'] };
    }
    if (parsed.success) {
      return { ok: true, value: parsed.data };
    }
    return { ok: false, issues: parsed.error.issues.map(issuePath) };
  };

export const describeIssues = (label: string, issues: readonly string[]): string => {
  const shown = issues.slice(0, MAX_LOGGED_ISSUES).join(', ');
  const hidden = issues.length - MAX_LOGGED_ISSUES;
  const more = hidden > 0 ? ` (+${String(hidden)} more)` : '';
  return `Malformed core payload on ${label}: ${shown}${more}`;
};
