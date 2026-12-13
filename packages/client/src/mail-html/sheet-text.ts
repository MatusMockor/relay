import type { CssRule } from './css-rules';

const STYLE_END = /<\/style/i;

const escaped = (body: string): string => body.replace(/</g, '\\3c ');

export const rewrittenSheet = (
  source: string,
  rules: readonly CssRule[],
  bodies: readonly string[],
): string | null => {
  const parts: string[] = [];
  let position = 0;
  rules.forEach((rule, index) => {
    const body = bodies[index] ?? rule.body;
    if (body === rule.body) {
      return;
    }
    parts.push(source.slice(position, rule.start), escaped(body));
    position = rule.end;
  });
  parts.push(source.slice(position));
  const sheet = parts.join('');
  return STYLE_END.test(sheet) ? null : sheet;
};
