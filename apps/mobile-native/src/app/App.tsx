import type { MailClient } from '@relay/client';
import { ClientProvider } from '@relay/client/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { initialWindowMetrics, SafeAreaProvider } from 'react-native-safe-area-context';
import { RootNavigator } from '../navigation/RootNavigator';
import { palette } from '../theme/palette';
import { useRelayFonts } from '../theme/use-fonts';
import { ToastHost } from '../ui/ToastHost';
import { appToasts } from '../ui/toasts';
import { type AppServices, AppServicesProvider } from './app-services';

export interface AppProps {
  readonly client: MailClient;
  readonly services: AppServices;
  readonly queryClient?: QueryClient;
}

const MOBILE_STALE_TIME_MS = 15_000;

const defaultQueryClient = () =>
  new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: MOBILE_STALE_TIME_MS,
        retry: 1,
        refetchOnWindowFocus: false,
      },
    },
  });

export function App({ client, services, queryClient: providedQueryClient }: AppProps) {
  const [queryClient] = useState(() => providedQueryClient ?? defaultQueryClient());
  const fontsReady = useRelayFonts();
  return (
    <GestureHandlerRootView style={styles.screen}>
      <ClientProvider client={client}>
        <AppServicesProvider services={services}>
          <QueryClientProvider client={queryClient}>
            <SafeAreaProvider initialMetrics={initialWindowMetrics} style={styles.screen}>
              <StatusBar style="light" />
              {fontsReady ? <RootNavigator /> : <View style={styles.screen} />}
              <ToastHost store={appToasts} />
            </SafeAreaProvider>
          </QueryClientProvider>
        </AppServicesProvider>
      </ClientProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: palette.bg },
});
