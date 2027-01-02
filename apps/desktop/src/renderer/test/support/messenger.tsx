import type { ChatClient } from '@relay/client';
import { createDemoChatClient, createDemoMailClient, demoChatIds } from '@relay/client/demo';
import { ChatClientProvider, ClientProvider, useChatSync } from '@relay/client/react';
import type { ChatConversationId, ChatMessage } from '@relay/shared';
import { QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { expect } from 'vitest';
import { AppContextProvider } from '../../src/data/hooks/services-context';
import { ContextMenuHost } from '../../src/features/context-menu/ContextMenuHost';
import { openContextMenu } from '../../src/features/context-menu/context-menu-store';
import { ConversationView } from '../../src/features/messenger/ConversationView';
import type { MessageMenuExtension } from '../../src/features/messenger/message/message-actions';
import { resetComposers } from '../../src/features/messenger/state/composer-store';
import { createBrowserPlatform } from '../../src/platform/BrowserPlatform';
import type { Platform } from '../../src/platform/Platform';
import { useSessionStore } from '../../src/session/session-store';
import { SessionController } from '../../src/session/SessionController';
import { resetStores, storageWith, testQueryClient } from './render-app';

export const MESSENGER_NOW = new Date(2026, 11, 29, 15, 0);

export const resetMessenger = (): void => {
  resetStores();
  resetComposers();
};

export const messengerClient = (
  overrides: Partial<ChatClient> = {},
  options: Parameters<typeof createDemoChatClient>[0] = {},
): ChatClient => ({
  ...createDemoChatClient({ now: () => MESSENGER_NOW, ...options }),
  ...overrides,
});

export interface MessengerRender {
  readonly opened: string[];
  readonly saved: { readonly name: string; readonly blob: Blob }[];
  readonly show: (conversationId: ChatConversationId) => void;
}

export interface MessengerRenderOptions {
  readonly client?: ChatClient;
  readonly conversationId?: ChatConversationId;
  readonly extensions?: readonly MessageMenuExtension[];
}

function Sync() {
  useChatSync();
  return null;
}

export const renderMessenger = ({
  client = messengerClient(),
  conversationId = demoChatIds.general,
  extensions,
}: MessengerRenderOptions = {}): MessengerRender => {
  const opened: string[] = [];
  const saved: { readonly name: string; readonly blob: Blob }[] = [];
  const platform: Platform = {
    ...createBrowserPlatform(storageWith({ mode: 'local' }), openContextMenu),
    openExternal: (url) => {
      opened.push(url);
    },
    saveFile: (blob, name) => {
      saved.push({ blob, name });
    },
  };
  const session = new SessionController(platform, useSessionStore, {
    demo: () => createDemoMailClient(),
  });
  const queryClient = testQueryClient();
  const mail = createDemoMailClient();
  const context = { platform, session, now: () => MESSENGER_NOW };
  const tree = (id: ChatConversationId) => (
    <QueryClientProvider client={queryClient}>
      <AppContextProvider value={context}>
        <ClientProvider client={mail}>
          <ChatClientProvider client={client}>
            <Sync />
            <ConversationView conversationId={id} messageExtensions={extensions} />
            <ContextMenuHost />
          </ChatClientProvider>
        </ClientProvider>
      </AppContextProvider>
    </QueryClientProvider>
  );
  const view = render(tree(conversationId));
  return {
    opened,
    saved,
    show: (id) => {
      view.rerender(tree(id));
    },
  };
};

export const messageFeed = (name = 'Správy'): Promise<HTMLElement> =>
  screen.findByRole('feed', { name });

export const messageRow = async (text: string, feed = 'Správy'): Promise<HTMLElement> => {
  const found = await within(await messageFeed(feed)).findByText(text, { exact: false });
  const row = found.closest<HTMLElement>('article');
  expect(row).not.toBeNull();
  return row ?? found;
};

export const openMessageMenu = async (text: string, feed = 'Správy'): Promise<HTMLElement> => {
  const row = await messageRow(text, feed);
  act(() => {
    fireEvent.contextMenu(row, { clientX: 40, clientY: 60 });
  });
  return screen.findByRole('menu', { name: 'Kontextové menu' });
};

export const chooseMenuItem = async (
  text: string,
  item: string,
  feed = 'Správy',
): Promise<void> => {
  const menu = await openMessageMenu(text, feed);
  await act(async () => {
    fireEvent.click(within(menu).getByRole('menuitem', { name: item }));
    await Promise.resolve();
  });
};

export const composer = (label: string | RegExp = /^Napísať do/): HTMLTextAreaElement =>
  screen.getByRole<HTMLTextAreaElement>('textbox', { name: label });

export const typeInto = (area: HTMLTextAreaElement, text: string): void => {
  act(() => {
    fireEvent.change(area, { target: { value: text } });
  });
};

export const pressIn = (element: Element, key: string, init: KeyboardEventInit = {}): void => {
  act(() => {
    fireEvent.keyDown(element, { key, ...init });
    fireEvent.keyUp(element, { key, ...init });
  });
};

export const click = (element: Element): void => {
  act(() => {
    fireEvent.click(element);
  });
};

export const pagedMessages = (
  messages: readonly ChatMessage[],
): Pick<ChatClient, 'listMessages'> => ({
  listMessages: ({ before, limit }) => {
    const older = messages.filter((message) => before === null || message.ts < before);
    const page = older.slice(-limit);
    return Promise.resolve({
      messages: page,
      nextBefore: older.length > page.length ? (page[0]?.ts ?? null) : null,
    });
  },
});
