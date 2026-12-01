export interface RecipientText {
  readonly finished: string;
  readonly rest: string;
}

const SEPARATORS: ReadonlySet<string> = new Set([',', ';', '\n']);

const lastSeparator = (text: string): number => {
  let quoted = false;
  let angled = false;
  let last = -1;
  for (let index = 0; index < text.length; index += 1) {
    const character = text.charAt(index);
    quoted = character === '"' ? !quoted : quoted;
    angled = character === '<' || (angled && character !== '>');
    if (!quoted && !angled && SEPARATORS.has(character)) {
      last = index;
    }
  }
  return last;
};

export const hasSeparator = (text: string): boolean => /[,;\n]/.test(text);

export const splitRecipientText = (text: string): RecipientText => {
  const last = lastSeparator(text);
  if (last === -1) {
    return { finished: '', rest: text };
  }
  return { finished: text.slice(0, last), rest: text.slice(last + 1).trimStart() };
};
