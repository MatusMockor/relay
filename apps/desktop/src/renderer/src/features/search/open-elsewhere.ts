import type { AgentRun, DiscordCheck } from '@relay/shared';
import type { Platform } from '../../platform/Platform';
import { agentsFolder, DISCORD_HOME } from '../../state/folders';
import { setUi, useUiStore } from '../../state/ui-store';
import { runKeyOf } from '../agents/run-key';
import { openDiscordShortcut } from '../discord-web/discord-pick';
import { runBackGuards } from '../mail/back-guards';
import { selectFolder } from '../mail/navigation';
import type { DiscordHit } from './discord/discord-matches';
import { rememberSearch } from './recent-searches';
import { closeSearchPalette } from './search-actions';

type Browser = Pick<Platform, 'openExternal'>;

const leaveSearch = (query: string): void => {
  rememberSearch(query);
  closeSearchPalette();
};

const goInside = (run: () => void): void => {
  if (useUiStore.getState().reply !== null) {
    runBackGuards();
  }
  run();
};

export const openRunResult = (run: AgentRun, query: string, browser: Browser): void => {
  leaveSearch(query);
  if (run.url !== null) {
    browser.openExternal(run.url);
    return;
  }
  goInside(() => {
    selectFolder(agentsFolder(run.source));
    setUi({ agentRunKey: runKeyOf(run) });
  });
};

const openCheck = ({ outcome }: DiscordCheck, browser: Browser): void => {
  if (outcome.status === 'started') {
    browser.openExternal(outcome.url);
    return;
  }
  goInside(() => {
    selectFolder(DISCORD_HOME);
  });
};

export const openDiscordHit = (hit: DiscordHit, query: string, browser: Browser): void => {
  leaveSearch(query);
  if (hit.kind === 'check') {
    openCheck(hit.check, browser);
    return;
  }
  goInside(() => {
    openDiscordShortcut(hit.shortcut.id);
  });
};
