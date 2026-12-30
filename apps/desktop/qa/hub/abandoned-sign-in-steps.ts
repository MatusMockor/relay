import assert from 'node:assert/strict';
import { ABANDONED_CODE } from '../agents/agent-world';
import { LAUNCHER } from '../app/names';
import { invokeRelay } from '../app/relay-bridge';
import { toast } from '../app/toasts';
import { openDialog } from './handoff-steps';
import type { HubContext } from './hub-context';

const SETTLE_MS = 3_000;
const CODE = 'Párovací kód';

export const abandonSignIn = async (context: HubContext): Promise<void> => {
  const { agents, check, page } = context;
  await check.attempt('the sign-in of the launcher says where the code comes from', async () => {
    const dialog = await openDialog(context);
    await dialog.getByText('Settings > Sharing & access').waitFor();
    await dialog.getByText('t3 auth pairing create', { exact: true }).waitFor();
  });
  await check.attempt('a cancelled sign-in of the launcher is not stored', async () => {
    const dialog = page.getByRole('dialog', { name: LAUNCHER.title });
    const form = dialog.getByRole('form', { name: LAUNCHER.signIn });
    const release = agents.launcher.holdAnswers();
    try {
      await form.getByLabel('Adresa T3 servera').fill(agents.launcher.origin);
      await form.getByLabel(CODE).click();
      await page.keyboard.type(ABANDONED_CODE);
      await page.keyboard.press('Enter');
      await form.getByRole('button', { name: 'Prihlasujem…' }).waitFor();
      await context.screenshot('sign-in before it is cancelled');
      await page.keyboard.press('Escape');
      await dialog.waitFor({ state: 'detached' });
    } finally {
      release();
    }
    await page.waitForTimeout(SETTLE_MS);
    const connection = (await invokeRelay(page, 'local.launcher.connection')) as {
      readonly state: string;
    };
    assert.equal(connection.state, 'missing');
    assert.equal(await toast(page, 'Relay je prihlásený').count(), 0);
    const reopened = await openDialog(context);
    assert.equal(await reopened.getByLabel(CODE).inputValue(), '');
    await page.keyboard.press('Escape');
    await reopened.waitFor({ state: 'detached' });
  });
};
