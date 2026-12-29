import type { ChatClient } from '@relay/client';
import { createDemoChatClient } from '@relay/client/demo';
import type { ChatSearchHit, SearchChatInput } from '@relay/shared';
import { act, fireEvent, screen, within } from '@testing-library/react';
import { vi } from 'vitest';
import type { Folder } from '../../src/state/folders';
import { setUi } from '../../src/state/ui-store';
import { advance } from './search-palette';
import { renderSources } from './source-app';

type Answer = (
  hits: readonly ChatSearchHit[],
  input: SearchChatInput,
) => Promise<readonly ChatSearchHit[]>;

export interface SearchableChatOptions {
  readonly isStored?: (hit: ChatSearchHit) => boolean;
  readonly provider?: Answer;
  readonly demo?: ChatClient;
}

export interface SearchableChat {
  readonly client: ChatClient;
  readonly requests: SearchChatInput[];
}

export const PROVIDER_DELAY_MS = 500;

export const searchableChat = ({
  isStored = () => true,
  provider = (hits) => Promise.resolve(hits),
  demo = createDemoChatClient(),
}: SearchableChatOptions = {}): SearchableChat => {
  const requests: SearchChatInput[] = [];
  const searchMessages: ChatClient['searchMessages'] = async (input) => {
    requests.push(input);
    const hits = await demo.searchMessages(input);
    return input.source === 'provider' ? [...(await provider(hits, input))] : hits.filter(isStored);
  };
  return { client: { ...demo, searchMessages }, requests };
};

export const answerAfter =
  (delayMs: (input: SearchChatInput) => number): Answer =>
  (hits, input) =>
    new Promise((resolve) => {
      setTimeout(() => {
        resolve(hits);
      }, delayMs(input));
    });

export const openChatSearch = async (client: ChatClient, folder: Folder): Promise<void> => {
  await renderSources({ features: { chat: true }, demoChat: () => client });
  await screen.findByRole('button', { name: /^Všetky správy/ });
  act(() => {
    setUi({ folder });
  });
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  act(() => {
    setUi({ overlay: { kind: 'search' } });
  });
  await advance(0);
};

export const chatPalette = (): HTMLElement => screen.getByRole('dialog', { name: /^Hľadať / });

export const chatSearchBox = (): HTMLInputElement =>
  within(chatPalette()).getByRole<HTMLInputElement>('combobox');

export const searchFor = async (value: string): Promise<void> => {
  act(() => {
    fireEvent.change(chatSearchBox(), { target: { value } });
  });
  await advance(0);
};

export const wait = async (ms: number): Promise<void> => {
  await advance(ms);
  await advance(1);
};

export const askSlack = (): Promise<void> => wait(PROVIDER_DELAY_MS);

export const pressInSearch = async (key: string): Promise<void> => {
  act(() => {
    fireEvent.keyDown(chatSearchBox(), { key });
  });
  await advance(0);
};

export const rowsIn = (name: string): string[] => {
  const group = within(chatPalette()).queryByRole('group', { name });
  return group === null
    ? []
    : within(group)
        .queryAllByRole('option')
        .map((row) => row.textContent);
};

export const notes = (): string[] =>
  within(chatPalette())
    .queryAllByRole('status')
    .map((note) => note.textContent);

export const places = (): string[] => {
  const group = within(chatPalette()).queryByRole('group', { name: 'Kde hľadať' });
  return group === null
    ? []
    : within(group)
        .getAllByRole('button')
        .map((button) => button.textContent);
};

export const chosenPlace = (): string | undefined =>
  within(within(chatPalette()).getByRole('group', { name: 'Kde hľadať' }))
    .getAllByRole('button')
    .find((button) => button.getAttribute('aria-pressed') === 'true')?.textContent;
