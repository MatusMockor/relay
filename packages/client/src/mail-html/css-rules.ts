export interface CssRule {
  readonly selector: string;
  readonly body: string;
  readonly start: number;
  readonly end: number;
  readonly dark: boolean;
}

export const DARK_MEDIA = /prefers-color-scheme\s*:\s*dark/i;

const GROUP_RULE = /^@(?:media|supports|container|layer|document|scope|(?:-webkit-)?keyframes)\b/i;

type Block =
  | { readonly kind: 'group'; readonly dark: boolean }
  | {
      readonly kind: 'rule';
      readonly selector: string;
      readonly start: number;
      readonly dark: boolean;
    };

const blockOf = (selector: string, start: number, dark: boolean): Block => {
  const prelude = selector.trim();
  if (!GROUP_RULE.test(prelude)) {
    return { kind: 'rule', selector, start, dark };
  }
  return {
    kind: 'group',
    dark: dark || DARK_MEDIA.test(prelude),
  };
};

export const cssRules = (css: string): CssRule[] | null => {
  const rules: CssRule[] = [];
  const blocks: Block[] = [];
  let selectorStart = 0;
  for (let index = 0; index < css.length; index += 1) {
    const char = css.charAt(index);
    const parent = blocks.at(-1);
    if (char === ';') {
      selectorStart = index + 1;
    }
    if (char === '{') {
      if (parent?.kind === 'rule') {
        return null;
      }
      blocks.push(blockOf(css.slice(selectorStart, index), index + 1, parent?.dark ?? false));
      selectorStart = index + 1;
    }
    if (char === '}') {
      if (parent === undefined) {
        return null;
      }
      if (parent.kind === 'rule') {
        const { selector, start, dark } = parent;
        rules.push({ selector, start, dark, body: css.slice(start, index), end: index });
      }
      blocks.pop();
      selectorStart = index + 1;
    }
  }
  return blocks.length === 0 ? rules : null;
};

export const withRuleBodies = (
  css: string,
  rules: readonly CssRule[],
  bodies: readonly string[],
): string => {
  const parts: string[] = [];
  let position = 0;
  rules.forEach((rule, index) => {
    parts.push(css.slice(position, rule.start), bodies[index] ?? rule.body);
    position = rule.end;
  });
  parts.push(css.slice(position));
  return parts.join('');
};
