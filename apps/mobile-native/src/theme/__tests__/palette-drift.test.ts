import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { palette } from '../palette';

const DARK_THEME_CSS = join(__dirname, '../../../../../packages/ui/src/styles/themes/dark.css');

const cssVariables = (css: string): Map<string, string> =>
  new Map(
    [...css.matchAll(/--([a-z0-9-]+):\s*([^;]+);/g)].map(([, name = '', value = '']) => [
      name,
      value.trim(),
    ]),
  );

const kebabCase = (token: string): string =>
  token.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);

describe('palette', () => {
  it('matches the desktop dark theme variables', () => {
    const variables = cssVariables(readFileSync(DARK_THEME_CSS, 'utf8'));

    const drift = Object.entries(palette)
      .map(([token, value]) => ({
        token,
        native: value.toLowerCase(),
        desktop: variables.get(kebabCase(token))?.toLowerCase(),
      }))
      .filter(({ native, desktop }) => native !== desktop);

    expect(Object.keys(palette)).toHaveLength(14);
    expect(drift).toEqual([]);
  });
});
