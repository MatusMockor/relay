import { withoutImportant } from './color-policy';
import type { CssEdit } from './css-splice';
import { type CssToken, type Declaration, tokenSpans } from './css-text';

export type TokenMap = (token: string) => string | null;

export const deletionOf = ({ start, end }: Declaration): CssEdit => ({ start, end, text: '' });

export const colorTokensOf = (declaration: Declaration): CssToken[] | null =>
  tokenSpans(withoutImportant(declaration.value));

export const tokenEdits = (declaration: Declaration, map: TokenMap): CssEdit[] | null => {
  const tokens = colorTokensOf(declaration);
  const mapped = tokens?.map((token) => ({ token, text: map(token.text) })) ?? [];
  if (tokens === null || mapped.some(({ text }) => text === null)) {
    return null;
  }
  return mapped.flatMap(({ token, text }) =>
    text === null || text === token.text
      ? []
      : [
          {
            start: declaration.valueStart + token.start,
            end: declaration.valueStart + token.end,
            text,
          },
        ],
  );
};

export const allEdits = (lists: readonly (readonly CssEdit[] | null)[]): CssEdit[] | null =>
  lists.some((list) => list === null) ? null : lists.flatMap((list) => list ?? []);
