import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { expect } from 'vitest';
import type { Folder } from '../../../src/renderer/src/state/folders';
import { setUi } from '../../../src/renderer/src/state/ui-store';
import { renderSources } from '../../../src/renderer/test/support/source-app';
import type { SlackDesktop } from './slack-desktop';

export const STORED = 'Slack';
export const OLDER = 'Ďalšie správy v Slacku';

export const openChatApp = async (
  { client }: SlackDesktop,
  folder: Folder,
  { connected = true }: { readonly connected?: boolean } = {},
): Promise<void> => {
  await renderSources({ features: { chat: true }, demoChat: () => client });
  await waitFor(() => {
    expect(screen.queryAllByRole('button', { name: /Acme Digital/ }).length > 0).toBe(connected);
  });
  act(() => {
    setUi({ folder });
  });
};

export const chatPalette = (): HTMLElement => screen.getByRole('dialog', { name: /^Hľadať / });

export const openChatSearch = async (
  slack: SlackDesktop,
  folder: Folder,
  options?: Parameters<typeof openChatApp>[2],
): Promise<void> => {
  await openChatApp(slack, folder, options);
  act(() => {
    setUi({ overlay: { kind: 'search' } });
  });
  await screen.findByRole('dialog', { name: /^Hľadať / });
};

export const chatSearchBox = (): HTMLInputElement =>
  within(chatPalette()).getByRole<HTMLInputElement>('combobox');

export const searchFor = (value: string): void => {
  act(() => {
    fireEvent.change(chatSearchBox(), { target: { value } });
  });
};

export const pressInSearch = (key: string): void => {
  act(() => {
    fireEvent.keyDown(chatSearchBox(), { key });
  });
};

export const pressButton = (name: string): void => {
  fireEvent.click(within(chatPalette()).getByRole('button', { name }));
};

const group = (name: string): HTMLElement | null =>
  within(chatPalette()).queryByRole('group', { name });

export const rowsIn = (name: string): string[] => {
  const section = group(name);
  return section === null
    ? []
    : within(section)
        .queryAllByRole('option')
        .map((row) => row.textContent);
};

export const findRows = (name: string, texts: readonly string[]): Promise<void> =>
  waitFor(() => {
    const rows = rowsIn(name);
    expect(rows).toHaveLength(texts.length);
    texts.forEach((text, index) => {
      expect(rows[index]).toContain(text);
    });
  });

export const slackAnswered = (): Promise<void> =>
  waitFor(() => {
    expect(group(OLDER)?.getAttribute('aria-busy')).toBe('false');
  });

export const notes = (): string[] =>
  within(chatPalette())
    .queryAllByRole('status')
    .map((note) => note.textContent);

const placeButtons = (): HTMLElement[] => {
  const section = group('Kde hľadať');
  return section === null ? [] : within(section).getAllByRole('button');
};

export const searchPlaces = (): string[] => placeButtons().map((button) => button.textContent);

export const chosenPlace = (): string | undefined =>
  placeButtons().find((button) => button.getAttribute('aria-pressed') === 'true')?.textContent;

export const askedSlack = ({ acme, severka }: SlackDesktop): string[] =>
  [acme, severka]
    .flatMap((slack) => slack.requestsTo('search.messages'))
    .map(({ params }) => params.query ?? '');
