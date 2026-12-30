import { sendQueue } from '@relay/client';
import { WINDOW_SAVE_DEADLINE_MS } from '@relay/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import {
  type AppContextValue,
  AppContextProvider,
  ServicesProvider,
} from './data/hooks/services-context';
import { ChatGate } from './data/hooks/ChatGate';
import { withLocalNetworkMode } from './data/local-network-mode';
import { resetContextMenu } from './features/context-menu/context-menu-store';
import { closeLauncher } from './features/launcher/launcher-store';
import { AppShell } from './features/shell/AppShell';
import { endReplies } from './features/mail/leaving-reply';
import { selectFolder } from './features/mail/navigation';
import { forgetLoadedReturned } from './features/mail/returned-store';
import { useScopePersistence } from './features/shell/scope-persistence';
import { resetChat } from './features/side/chat-store';
import { OnboardingScreen } from './features/onboarding/OnboardingScreen';
import { ConnectedComposers } from './features/messenger/state/ConnectedComposers';
import { MenuCommandListener } from './features/updates/MenuCommandListener';
import { UpdatePrompt } from './features/updates/UpdatePrompt';
import { withinLimit } from './lib/within-limit';
import { useSessionStore } from './session/session-store';
import { NEXT } from './state/folders';
import { resetToasts } from './state/toast-store';
import { setUi } from './state/ui-store';
import { forgetLoadedRecovered } from './features/mail/recovery/recovered-store';
import { useSaveOnWindowClose } from './state/use-save-on-window-close';
import { createDocumentThemeController } from './theme/document-theme';
import { ThemeProvider } from './theme/theme-context';
import type { ThemeController } from './theme/theme-controller';

export interface AppProps extends AppContextValue {
  readonly createQueryClient?: () => QueryClient;
  readonly theme?: ThemeController;
}

interface QueryClientSlot {
  readonly client: QueryClient;
  readonly key: number;
}

const defaultQueryClient = () =>
  new QueryClient({
    defaultOptions: { queries: { staleTime: 15_000, retry: 1, refetchOnWindowFocus: false } },
  });

const closeSessionViews = (): void => {
  if (useSessionStore.getState().services === null) {
    return;
  }
  closeLauncher();
  setUi({ overlay: null });
  selectFolder(NEXT);
};

function Root({ createQueryClient }: { readonly createQueryClient: () => QueryClient }) {
  const phase = useSessionStore((state) => state.phase);
  const services = useSessionStore((state) => state.services);
  const slots = useRef(new WeakMap<object, QueryClientSlot>());
  const created = useRef(0);
  const owner = services ?? slots;
  const slot = slots.current.get(owner) ?? {
    client: withLocalNetworkMode(createQueryClient(), services),
    key: (created.current += 1),
  };
  slots.current.set(owner, slot);
  if (phase === 'booting') {
    return (
      <>
        <div className="win-drag" />
        <div className="loading" role="status">
          Načítavam…
        </div>
      </>
    );
  }
  const content =
    phase === 'ready' && services !== null ? (
      <AppShell />
    ) : (
      <>
        <div className="win-drag" />
        <OnboardingScreen />
      </>
    );
  return (
    <QueryClientProvider key={slot.key} client={slot.client}>
      {services === null ? (
        content
      ) : (
        <ServicesProvider services={services}>
          <ChatGate>
            <ConnectedComposers />
            {content}
          </ChatGate>
        </ServicesProvider>
      )}
    </QueryClientProvider>
  );
}

export function App({ createQueryClient = defaultQueryClient, theme, ...context }: AppProps) {
  const [controller] = useState(() => theme ?? createDocumentThemeController());
  useScopePersistence();
  useSaveOnWindowClose(context.platform);
  useEffect(
    () =>
      context.session.addTeardown(async () => {
        resetChat();
        resetContextMenu();
        resetToasts();
        forgetLoadedReturned();
        forgetLoadedRecovered();
        const replies = withinLimit(endReplies(), WINDOW_SAVE_DEADLINE_MS);
        closeSessionViews();
        await Promise.all([replies, sendQueue.flushAll()]);
      }),
    [context.session],
  );
  useEffect(() => {
    void context.session.boot();
    return () => {
      context.session.dispose();
    };
  }, [context.session]);
  return (
    <AppContextProvider value={context}>
      <ThemeProvider controller={controller}>
        <Root createQueryClient={createQueryClient} />
        <UpdatePrompt />
        <MenuCommandListener />
      </ThemeProvider>
    </AppContextProvider>
  );
}
