// @vitest-environment jsdom
import { act, screen, waitFor, within } from '@testing-library/react';
import { demoChatIds } from '@relay/client/demo';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { conversationIcon } from '../src/features/sources/conversation-icon';
import { chatWorkspaceFolder } from '../src/state/folders';
import { setUi } from '../src/state/ui-store';
import { conversationKey } from '../src/state/open-item';
import { resetMessenger } from './support/messenger';
import { renderSources } from './support/source-app';

const drawingOf = (element: Element | null | undefined): string | undefined =>
  element?.querySelector('.who svg')?.innerHTML;

describe('icons of channels', () => {
  beforeEach(resetMessenger);
  afterEach(resetMessenger);

  it('tells private channels, public channels and people apart', () => {
    expect(conversationIcon('channel')).toBe('hash');
    expect(conversationIcon('privateChannel')).toBe('lock');
    expect(conversationIcon('direct')).toBe(conversationIcon('group'));
  });

  it('draws a private channel differently from a public one in the list', async () => {
    await renderSources({ features: { chat: true } });
    await screen.findByRole('button', { name: /Acme Digital/ });
    act(() => {
      setUi({ folder: chatWorkspaceFolder(demoChatIds.acme) });
    });
    const rowOf = (key: string) =>
      within(screen.getByRole('listbox', { name: 'Konverzácie' }))
        .getAllByRole('option')
        .find((row) => row.dataset.row === key);
    await waitFor(() => {
      expect(drawingOf(rowOf(conversationKey(demoChatIds.management)))).toBeDefined();
    });
    expect(drawingOf(rowOf(conversationKey(demoChatIds.management)))).not.toBe(
      drawingOf(rowOf(conversationKey(demoChatIds.general))),
    );
  });
});
