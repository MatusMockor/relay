import type { AgentRun, DiscordCheck } from '@relay/shared';
import { agentsFolder, DISCORD_HOME } from '../../state/folders';
import { setUi, useUiStore } from '../../state/ui-store';
import { runKeyOf } from '../agents/run-key';
import { type T3Thread, t3RunId } from '../agents/t3-thread';
import { openDiscordShortcut } from '../discord-web/discord-pick';
import { runBackGuards } from '../mail/back-guards';
import { openAgentWork, selectFolder } from '../mail/navigation';
import type { WorkMatch } from './agents/work-matches';
import type { DiscordHit } from './discord/discord-matches';
import { rememberSearch } from './recent-searches';
import { closeSearchPalette } from './search-actions';

export interface RunOpeners {
  readonly openRun: (run: AgentRun) => void;
  readonly openThread: (thread: T3Thread) => void;
}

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

const openFoundRun = (run: AgentRun, { openRun }: RunOpeners): void => {
  if (run.work !== null) {
    goInside(() => {
      openRun(run);
    });
    return;
  }
  if (run.url !== null) {
    openRun(run);
    return;
  }
  goInside(() => {
    selectFolder(agentsFolder(run.source));
    setUi({ agentRunKey: runKeyOf(run) });
  });
};

export const openWorkMatch = (match: WorkMatch, query: string, openers: RunOpeners): void => {
  leaveSearch(query);
  if (match.kind === 'run') {
    openFoundRun(match.run, openers);
    return;
  }
  goInside(() => {
    openAgentWork(match.hit.ref);
  });
};

const openCheck = ({ outcome }: DiscordCheck, { openThread }: RunOpeners): void => {
  if (outcome.status === 'started') {
    openThread({ runId: t3RunId(outcome), url: outcome.url });
    return;
  }
  goInside(() => {
    selectFolder(DISCORD_HOME);
  });
};

export const openDiscordHit = (hit: DiscordHit, query: string, openers: RunOpeners): void => {
  leaveSearch(query);
  if (hit.kind === 'check') {
    openCheck(hit.check, openers);
    return;
  }
  goInside(() => {
    openDiscordShortcut(hit.shortcut.id);
  });
};
