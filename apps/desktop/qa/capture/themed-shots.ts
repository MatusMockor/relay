import type { AppSession } from '../scenarios/app-session';

export type ShotKind = 'page' | 'screen';

const SCHEMES = ['light', 'dark'] as const;
const NAMES = { light: 'svetly', dark: 'tmavy' } as const;
const PAINT_MS = 350;

type Prepare = () => Promise<void>;

export const takeThemed = async (
  { app, page, shots }: Pick<AppSession, 'app' | 'page' | 'shots'>,
  name: string,
  kind: ShotKind = 'page',
  prepare: Prepare = () => Promise.resolve(),
): Promise<void> => {
  for (const colorScheme of SCHEMES) {
    await page.emulateMedia({ colorScheme });
    await page.waitForFunction(
      (theme) => document.documentElement.dataset.theme === theme,
      colorScheme,
    );
    await page.waitForTimeout(PAINT_MS);
    await prepare();
    const label = `${name}-${NAMES[colorScheme]}`;
    if (kind === 'page') {
      await shots.take(label);
      continue;
    }
    await shots.takeScreen(label, app.electron);
  }
};
