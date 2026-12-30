import assert from 'node:assert/strict';
import type { Page } from 'playwright';
import { addImapAccount, imapAccountOf } from '../app/imap-account';
import { closeLayers } from '../app/layers';
import { SOURCES, type SourceName } from '../app/names';
import { openNext, openSourcesPage } from '../app/places';
import { connectedStatus, connectFromSidebar, connectButton } from '../app/source-cards';
import {
  setUpHermes,
  setUpPaperclip,
  setUpT3,
  signInHermes,
  signInT3,
  submitTokens,
} from '../app/source-forms';
import { sidebarEntry } from '../app/sidebar';
import { ACME } from '../slack/slack-seed';
import { assertLive } from '../sources/slack-connect-steps';
import type { HubContext } from './hub-context';
import { assertSilent } from './traffic';

interface Connection {
  readonly source: SourceName;
  readonly press: (page: Page, source: SourceName) => Promise<void>;
  readonly fill: (context: HubContext) => Promise<void>;
  readonly silent: readonly string[];
}

const OPENING_MS = 400;

const fromPage: Connection['press'] = (page, source) => connectButton(page, source).click();

const CONNECTIONS: readonly Connection[] = [
  {
    source: SOURCES.slack,
    press: fromPage,
    fill: async ({ page, slack }) => {
      const { userToken, appToken } = slack.acme.self;
      await submitTokens(page.locator('body'), userToken, appToken);
      await sidebarEntry(page, ACME).waitFor();
      await assertLive(slack.acme);
    },
    silent: ['t3', 'hermes', 'paperclip', 'launcher', 'discord'],
  },
  {
    source: SOURCES.t3,
    press: connectFromSidebar,
    fill: async ({ agents, page }) => {
      await setUpT3(page.locator('body'), agents);
      await signInT3(page.locator('body'), agents);
    },
    silent: ['hermes', 'paperclip', 'launcher', 'discord'],
  },
  {
    source: SOURCES.hermes,
    press: connectFromSidebar,
    fill: async ({ agents, guard, page }) => {
      await setUpHermes(page.locator('body'), agents);
      await signInHermes(page.locator('body'), guard);
    },
    silent: ['paperclip', 'launcher', 'discord'],
  },
  {
    source: SOURCES.paperclip,
    press: fromPage,
    fill: ({ agents, page }) => setUpPaperclip(page.locator('body'), agents),
    silent: ['launcher', 'discord'],
  },
  {
    source: SOURCES.mail,
    press: fromPage,
    fill: ({ page, user }) => addImapAccount(page, imapAccountOf(user)),
    silent: ['launcher', 'discord'],
  },
];

export const connectEverything = async (context: HubContext): Promise<void> => {
  const { check, guard, page, screenshot } = context;
  for (const { source, press, fill, silent } of CONNECTIONS) {
    await check.attempt(`${source} is connected by its button`, async () => {
      await press(page, source);
      await page.waitForTimeout(OPENING_MS);
      await screenshot(`connect ${source}`);
      await fill(context);
      await closeLayers(page);
      await openSourcesPage(page);
      await connectedStatus(page, source).waitFor();
      assert.equal(await connectButton(page, source).count(), 0);
      await assertSilent(context, silent);
    });
  }
  await check.attempt('only the connected services were contacted', async () => {
    assert.deepEqual(await guard.blocked(), []);
  });
  await openNext(page);
};
