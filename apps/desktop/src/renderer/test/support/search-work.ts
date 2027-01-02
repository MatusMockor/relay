import type { AgentWorkHit, AgentWorkSearch } from '@relay/shared';
import { act, fireEvent, within } from '@testing-library/react';
import { expect } from 'vitest';
import { applyWorkEvent } from '../../src/features/agent-work/live/work-state';
import { workSlot } from '../../src/features/agent-work/live/work-store';
import { OLDER_WORK_SECTION } from '../../src/features/search/agents/OlderWorkSection';
import { AgentBridgeStub, agentRun, agentSnapshot } from './agent-bridge';
import {
  agentWorkDetail,
  AgentWorkBridgeStub,
  HERMES_WORK,
  PAPERCLIP_WORK,
} from './agent-work-bridge';
import { CONNECTED } from './new-work';
import { openHubSearch, renderSearchHub, type SearchHubOptions } from './search-hub';

export const ASK = 'Hľadať staršie v Hermese a Paperclipe';
export const AT = '2026-12-29T10:00:00.000Z';

export const TASK_HIT: AgentWorkHit = {
  ref: PAPERCLIP_WORK,
  title: 'Cenník pre jesennú ponuku',
  place: 'Ukážková firma',
  code: 'UKA-41',
  at: '2026-11-03T08:00:00.000Z',
  state: 'done',
};

export const TALK_HIT: AgentWorkHit = {
  ref: HERMES_WORK,
  title: 'Cenník z minulého roka',
  place: 'Predvolený',
  code: null,
  at: '2026-10-03T08:00:00.000Z',
  state: null,
};

export const answerOf = (...hits: AgentWorkHit[]): AgentWorkSearch => ({ hits, complete: true });

export const searchedWork = () => {
  const agents = new AgentBridgeStub();
  agents.setup = CONNECTED;
  agents.overview = [
    agentSnapshot({ source: 'hermes' }),
    agentSnapshot({
      source: 'paperclip',
      runs: [
        agentRun({
          source: 'paperclip',
          id: 'kontrola',
          title: 'Kontrola prekladu',
          agent: 'Jazykový redaktor',
          state: 'done',
          ending: 'stopped',
          code: 'UKA-7',
          url: null,
        }),
        agentRun({
          source: 'paperclip',
          id: 'korektura',
          title: 'Korektúra letáka',
          code: 'UKA-8',
          url: null,
        }),
      ],
    }),
  ];
  const work = new AgentWorkBridgeStub();
  work.found = { hermes: answerOf(TALK_HIT), paperclip: answerOf(TASK_HIT) };
  return {
    agents,
    work,
    show: (options: SearchHubOptions = {}) =>
      renderSearchHub({ agents, work, withAgentsView: false, ...options }),
  };
};
export type SearchedWork = ReturnType<typeof searchedWork>;

export const option = (dialog: HTMLElement, text: string) =>
  within(dialog)
    .getAllByRole('option')
    .find((row) => row.textContent.includes(text));

export const tapOption = (dialog: HTMLElement, text: string): void => {
  const row = option(dialog, text);
  expect(row).toBeDefined();
  act(() => {
    fireEvent.click(row ?? dialog);
  });
};

export const openScope = async (query: string): Promise<HTMLElement> => {
  const dialog = await openHubSearch(query);
  fireEvent.click(await within(dialog).findByRole('button', { name: 'Agenti' }));
  await within(dialog).findByText(ASK);
  return dialog;
};

export const older = (dialog: HTMLElement) =>
  within(dialog).findByRole('group', { name: OLDER_WORK_SECTION });

export const keepInMemory = (...outputs: readonly string[]): void => {
  const slot = workSlot(PAPERCLIP_WORK);
  const detail = agentWorkDetail({
    title: 'Porovnanie ponúk',
    code: 'UKA-12',
    entries: outputs.map((title, index) => ({
      kind: 'document',
      id: `dokument-${String(index)}`,
      key: `dokument-${String(index)}`,
      title,
      excerpt: '',
      at: AT,
    })),
  });
  slot.open(AT);
  slot.update((state) => applyWorkEvent(state, { type: 'detail', detail }, AT));
};
