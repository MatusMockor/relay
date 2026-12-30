import type { Page } from 'playwright';
import type { AgentWorld } from '../agents/agent-world';
import { invokeRelay } from '../app/relay-bridge';
import { SOURCES } from '../app/names';
import { ACME, ACME_CHANNEL, TEXTS } from '../slack/slack-seed';
import type { SlackWorld } from '../slack/slack-world';
import { OLD_REPLY, storeOldReply } from './old-reply';

export interface OldWorld {
  readonly slack: SlackWorld;
  readonly agents: AgentWorld;
}

export interface OldProfile {
  readonly name: string;
  readonly features: Readonly<Record<'chat' | 'discord' | 'launcher' | 'agentOverview', boolean>>;
  readonly sourceReads: Readonly<Record<string, string>>;
  readonly sidebar: readonly string[];
  readonly waiting: readonly string[];
  readonly settled: readonly string[];
  connect(page: Page, world: OldWorld): Promise<void>;
}

export const SHORTCUT = 'Tím Relay';

const SHORTCUTS = [
  {
    id: 'shortcut-1',
    serverId: '123456789012345678',
    channelId: '234567890123456789',
    label: SHORTCUT,
  },
];

const AGENT_SOURCES = [SOURCES.t3, SOURCES.hermes, SOURCES.paperclip];

const switchedOff: OldProfile = {
  name: 'features off',
  features: { chat: false, discord: false, launcher: false, agentOverview: false },
  sourceReads: {},
  sidebar: [SOURCES.slack, SOURCES.discord, ...AGENT_SOURCES, SOURCES.mail],
  waiting: [],
  settled: [],
  connect: () => Promise.resolve(),
};

const switchedOn: OldProfile = {
  name: 'features on',
  features: { chat: true, discord: true, launcher: true, agentOverview: true },
  sourceReads: { chat: 'local.chat.connections.list', agents: 'local.agents.setup' },
  sidebar: [ACME, SOURCES.discord, ...AGENT_SOURCES, SOURCES.mail],
  waiting: [TEXTS.directLater],
  settled: [OLD_REPLY],
  connect: async (page, { agents, slack }) => {
    await invokeRelay(page, 'settings.device.set', { discord: { shortcuts: SHORTCUTS } });
    await invokeRelay(page, 'local.chat.connections.connect', {
      provider: 'slack',
      userToken: slack.acme.self.userToken,
      appToken: slack.acme.self.appToken,
    });
    await invokeRelay(page, 'local.agents.configure', {
      source: 't3',
      config: {
        mcpUrl: agents.t3.mcpUrl,
        webUrl: 'https://t3.example.test/',
        machineName: 'Linux',
      },
    });
    await invokeRelay(page, 'local.agents.signIn', {
      source: 't3',
      pairingCode: agents.t3.pairingCode,
    });
    await invokeRelay(page, 'local.agents.configure', {
      source: 'paperclip',
      config: { connection: { kind: 'direct', baseUrl: agents.paperclip.url }, webUrl: null },
    });
    await page.reload();
    await page.getByText(ACME_CHANNEL, { exact: true }).first().waitFor();
    await storeOldReply(page, slack);
  },
};

export const OLD_PROFILES: readonly OldProfile[] = [switchedOff, switchedOn];
