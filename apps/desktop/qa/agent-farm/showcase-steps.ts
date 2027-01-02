import { AGENT_ID, COMPANY_ID } from '@relay/agent-overview/testing';
import { assertNoWrites } from '../agent-work/expect-writes';
import { main, WORK, workButton } from '../agent-work/work-view';
import {
  agentComment,
  deskDocument,
  deskIssue,
  deskRun,
  minutesAgo,
} from '../agents/paperclip/paperclip-issue';
import { closeLayers } from '../app/layers';
import { SOURCES } from '../app/names';
import { openSearch } from '../app/search';
import { takeThemed } from '../capture/themed-shots';
import { openRow, taskCalled } from './farm-acts';
import type { FarmContext } from './farm-context';
import { IN_ORDER, OLDER, WAITING } from './farm-texts';
import { button, FARM, showAgentsList, showNext } from './farm-view';
import { stockWaiting } from './farm-waiting';
import { TEAM } from './farm-world';
import { waitUntilOpened } from './series-view';

const TOAST_MS = 7_000;
const DAY = 24 * 60;

const PRICES = `# Cenník služieb

| Služba | Minulý rok | Tento rok |
| --- | --- | --- |
| Údržba webu | 40 € | 45 € |
| Úprava textov | 30 € | 28 € |
| Grafický návrh | 120 € | 120 € |

Pri úprave textov navrhujem nižšiu cenu, lebo ju zákazníci objednávajú najčastejšie.`;

const CHANGES = `# Čo sa zmenilo

- Údržba webu je drahšia o 5 €.
- Úprava textov je lacnejšia o 2 €.
- Grafický návrh zostáva rovnaký.`;

const PAST: readonly (readonly [code: string, title: string, days: number])[] = [
  ['ACM-871', 'Porovnanie dodávateľov tlače', 52],
  ['ACM-846', 'Otázky pre dodávateľov obalov', 61],
  ['ACM-802', 'Hodnotenie dodávateľov za polrok', 78],
];

const tellStory = ({ agents }: FarmContext): void => {
  const task = taskCalled(agents, WAITING.prices);
  task.comments.splice(
    0,
    task.comments.length,
    agentComment(AGENT_ID, 'Porovnávam ceny s minulým rokom.', minutesAgo(230)),
    agentComment(
      AGENT_ID,
      'Cenník je hotový. Pri úprave textov navrhujem nižšiu cenu, ostatné ceny sú v tabuľke.',
      minutesAgo(181),
    ),
  );
  task.documents.splice(
    0,
    task.documents.length,
    deskDocument(AGENT_ID, {
      key: 'changes',
      title: 'Zmeny oproti minulému roku',
      body: CHANGES,
      updatedAt: minutesAgo(200),
    }),
    deskDocument(AGENT_ID, {
      key: 'prices',
      title: 'Cenník služieb na tento rok',
      body: PRICES,
      updatedAt: minutesAgo(182),
    }),
  );
};

const addPast = ({ agents }: FarmContext): void => {
  agents.paperclip.issues.push(
    ...PAST.map(([identifier, title, days]) =>
      deskIssue({
        companyId: COMPANY_ID,
        identifier,
        title,
        status: 'done',
        assigneeAgentId: TEAM.designer.id,
        createdAt: minutesAgo(days * DAY),
        updatedAt: minutesAgo(days * DAY),
        runs: [deskRun(TEAM.designer.id, 'succeeded', days * DAY)],
      }),
    ),
  );
};

const showLists = async (context: FarmContext): Promise<void> => {
  const { page } = context;
  await showNext(page);
  await page.waitForTimeout(TOAST_MS);
  await takeThemed(context, 'showcase next');
  await showAgentsList(page);
  await takeThemed(context, 'showcase agents');
};

const showWork = async (context: FarmContext): Promise<void> => {
  const { page } = context;
  await showNext(page);
  await main(page).getByRole('button', { name: FARM.startSeries }).click();
  await waitUntilOpened(page, WAITING.prices, IN_ORDER);
  await takeThemed(context, 'showcase series');
  await button(main(page), FARM.endSeries).click();
  await openRow(page, SOURCES.paperclip, WAITING.prices);
  await workButton(page, WORK.approve).click({ trial: true });
  await takeThemed(context, 'showcase task');
};

const showSearch = async (context: FarmContext): Promise<void> => {
  const { page } = context;
  await showNext(page);
  await openSearch(page, OLDER.query);
  const dialog = page.getByRole('dialog', { name: /^Hľadať/ });
  await dialog.getByRole('option').filter({ hasText: FARM.older }).click();
  await dialog.getByRole('option').filter({ hasText: OLDER.task }).waitFor();
  await takeThemed(context, 'showcase search');
  await closeLayers(page);
};

export const showcase = async (context: FarmContext): Promise<void> => {
  stockWaiting(context.agents);
  tellStory(context);
  addPast(context);
  await context.check.attempt('the sample pictures are taken without a write', () =>
    assertNoWrites(context, async () => {
      await showLists(context);
      await showWork(context);
      await showSearch(context);
    }),
  );
  stockWaiting(context.agents);
};
