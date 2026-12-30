import { conversationPane, waitForMessage } from '../app/messenger';
import { AGENTS } from '../app/names';
import { openAllAgents, openNext } from '../app/places';
import { foundAnywhere, openSearch } from '../app/search';
import { TEXTS } from '../slack/slack-seed';
import type { HubContext } from './hub-context';
import { takeEverywhere } from './hub-shots';
import { RUNS, UNREAD_MAIL } from './hub-world';

const FINDS = [
  { what: 'mail', query: 'stretnutie', text: UNREAD_MAIL },
  { what: 'a Slack message', query: 'kontrola prázdneho', text: TEXTS.lastReply },
  { what: 'an agent run', query: 'exportu', text: RUNS.working },
  { what: 'a hidden finished run', query: 'nastavení', text: RUNS.finished },
] as const;

export const searchEverywhere = async (context: HubContext): Promise<void> => {
  const { check, page } = context;
  for (const { what, query, text } of FINDS) {
    await check.attempt(`the search finds ${what}`, async () => {
      await openNext(page);
      await openSearch(page, query);
      await foundAnywhere(page, text).waitFor();
      await takeEverywhere(context, `search ${what}`);
      await page.keyboard.press('Escape');
    });
  }
  await check.attempt('a found message opens in its conversation', async () => {
    await openNext(page);
    await openSearch(page, 'faktur');
    await foundAnywhere(page, TEXTS.root).click();
    await waitForMessage(conversationPane(page), TEXTS.root);
  });
};

export const showAgents = async (context: HubContext): Promise<void> => {
  const { check, page } = context;
  await check.attempt('the agents page groups the runs', async () => {
    await openAllAgents(page);
    for (const section of AGENTS.sections) {
      await page.getByRole('main').getByRole('group', { name: section, exact: true }).waitFor();
    }
    await page.getByRole('option').filter({ hasText: RUNS.waiting }).first().click();
    await takeEverywhere(context, 'agents');
  });
};
