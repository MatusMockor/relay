import { FixedClock } from '@relay/agent-launch/testing';
import { describe, expect, it } from 'vitest';
import { DraftStore } from '../../src/discord/draft/draft-store';
import type { PickerState } from '../../src/discord/picker/picker-state';
import { draftView } from '../../src/discord/view/draft-view';
import { container, sourceMessage } from '../support/source-fixtures';
import { componentCount, expectWithinDiscordLimits } from './support/discord-limits';
import { launchAgent, LOCAL, project } from './support/memory-agent-directory';

const MANY = 80;
const LONG = 'ž'.repeat(400);

const many = <Item>(build: (index: number) => Item): Item[] =>
  Array.from({ length: MANY }, (_, index) => build(index));

const folders = many((index) => ({ path: `/work/${LONG}/${index}`, name: `${LONG}${index}` }));
const projects = many((index) =>
  project(LOCAL, `${LONG}${index}`, { title: LONG, workspaceRoot: `/${LONG}/${LONG}`, folders }),
);
const agents = many((index) => index).flatMap((index) =>
  ['a', 'b'].map((model) =>
    launchAgent(`${LONG}${index}`, `${LONG}${model}`, { provider: LONG, vendor: LONG }),
  ),
);
const manyModels = many((index) => launchAgent('main', `${index}`, { modelName: LONG }));

const largest: PickerState = {
  catalog: {
    environmentId: LOCAL,
    certainty: 'incomplete',
    machines: many((index) => ({
      environmentId: index === 0 ? LOCAL : `${LONG}${index}`,
      label: LONG,
      status: 'expired',
      isLocal: false,
    })),
    projects,
    agents: [...manyModels, ...agents],
    actions: ['check', 'propose', 'fix'],
    canAddProjects: true,
  },
  choice: {
    environmentId: LOCAL,
    project: projects[0] ?? null,
    folder: null,
    isFolderUnconfirmed: false,
    agent: manyModels[0] ?? null,
    action: 'fix',
  },
  pages: { project: 1, folder: 1, machine: 1, agent: 1, model: 1 },
  replaced: ['project', 'folder', 'machine', 'agent', 'model', 'action'],
  pendingEnvironmentId: null,
  wishes: [],
  defaultModel: { instanceId: 'main', driverKind: null, model: '40' },
  isDefaultUnsaved: true,
  projectNotice: 'existing',
};

describe('the largest possible picker', () => {
  it.each([true, false])(
    'fits the limits of Discord with an unsettled launch: %s',
    (isUnsettled) => {
      const drafts = new DraftStore(new FixedClock('2026-12-29T12:00:00.000Z'), 'Prihlás sa');
      const messages = Array.from({ length: 21 }, (_, index) =>
        sourceMessage({ id: String(index), text: '*'.repeat(4000), author: LONG }),
      );
      const draft = drafts.create({
        container: { ...container, name: LONG },
        preferenceContainerId: 'channel-1',
        messages,
        selectedMessages: messages,
      });

      const view = draftView({
        ...draft,
        revision: 999_999_999,
        isUnsettled,
        earlier: { url: 'https://t3.example.test/threads/env-1/thread-1', choiceSaved: false },
        picker: largest,
      });

      expectWithinDiscordLimits(view);
      expect(componentCount(view)).toBeGreaterThan(30);
    },
  );
});
