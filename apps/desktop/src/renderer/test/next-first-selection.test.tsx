// @vitest-environment jsdom
import { createDemoChatClient, demoChatIds } from '@relay/client/demo';
import type { AgentOverviewSetup } from '@relay/shared';
import { act, fireEvent, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AgentBridgeStub, agentRun, agentSnapshot } from './support/agent-bridge';
import { gate } from './support/gate';
import {
  nextRows,
  press,
  renderNext,
  resetNext,
  rowOf,
  rowTitled,
  selectedTitle,
} from './support/render-next';

const GENERAL = `message:${demoChatIds.general}`;

const SIGNED_IN: AgentOverviewSetup = {
  config: {
    t3: {
      mcpUrl: 'https://t3.example.test/mcp',
      webUrl: 'https://t3.example.test',
      machineName: null,
    },
    hermes: { baseUrl: 'https://hermes.example.test', signInProvider: 'github' },
    paperclip: null,
  },
  signIn: {
    t3: { status: 'signedIn', expiresAt: null },
    hermes: { status: 'signedIn', expiresAt: null },
  },
};

const waitingRun = (source: 't3' | 'hermes', title: string, minutes: number) =>
  agentRun({
    source,
    id: title,
    title,
    state: 'needsMe',
    updatedAt: new Date(Date.now() - minutes * 60_000).toISOString(),
  });

const OLDER = waitingRun('t3', 'Staršia otázka', 30);
const NEWER = { ...waitingRun('hermes', 'Novšia otázka', 20), urgent: true };
const FIRST = { ...waitingRun('hermes', 'Najdlhšie čaká', 25), urgent: true };

const firstTitle = () => nextRows()[0]?.querySelector('b')?.textContent;

describe('the first selection of the next view', () => {
  let agents: AgentBridgeStub;

  const publish = async (...runs: (typeof NEWER)[]) => {
    await act(async () => {
      agents.publish({
        type: 'source.changed',
        snapshot: agentSnapshot({ source: 'hermes', runs }),
      });
      await Promise.resolve();
    });
  };

  const showBeforeSlack = async () => {
    const slack = gate();
    renderNext({
      bridge: agents.bridge,
      chat: createDemoChatClient({ attentionReads: slack.wait }),
    });
    await waitFor(() => {
      expect(rowTitled(OLDER.title)).toBeDefined();
    });
    return async () => {
      slack.open();
      await waitFor(() => {
        expect(rowOf(GENERAL)).toBeDefined();
      });
    };
  };

  beforeEach(() => {
    resetNext();
    agents = new AgentBridgeStub();
    agents.overview = [agentSnapshot({ source: 't3', runs: [OLDER] })];
  });

  afterEach(resetNext);

  it('follows the first row while Slack is still loading', async () => {
    const finishSlack = await showBeforeSlack();
    expect(selectedTitle()).toBe(OLDER.title);
    await finishSlack();

    expect(rowOf(GENERAL)?.getAttribute('aria-selected')).toBe('true');
    expect(nextRows()[0]).toBe(rowOf(GENERAL));
  });

  it.each([
    [
      'a click',
      () => {
        fireEvent.click(rowTitled(OLDER.title) ?? document.body);
      },
    ],
    [
      'a key',
      () => {
        press('ArrowUp');
      },
    ],
  ])('stays where the owner put it with %s before Slack loaded', async (_, choose) => {
    const finishSlack = await showBeforeSlack();
    choose();
    await finishSlack();

    expect(selectedTitle()).toBe(OLDER.title);
  });

  it('waits for the first reading of every connected agent and then never moves', async () => {
    agents.setup = SIGNED_IN;
    renderNext({ bridge: agents.bridge, hiddenSources: ['slack'] });
    await waitFor(() => {
      expect(selectedTitle()).toBe(OLDER.title);
      expect(nextRows().some(({ id }) => id.startsWith('next-mail:'))).toBe(true);
    });
    await publish(NEWER);
    await waitFor(() => {
      expect(selectedTitle()).toBe(NEWER.title);
    });
    await publish(FIRST, NEWER);
    await waitFor(() => {
      expect(firstTitle()).toBe(FIRST.title);
    });

    expect(selectedTitle()).toBe(NEWER.title);
  });
});
