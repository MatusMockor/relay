import type { MailClient } from '@relay/client';
import { ClientProvider } from '@relay/client/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { initialWindowMetrics, SafeAreaProvider } from 'react-native-safe-area-context';
import { RootNavigator } from '../navigation/RootNavigator';
import { palette } from '../theme/palette';
import { useRelayFonts } from '../theme/use-fonts';
import { type AppServices, AppServicesProvider } from './app-services';

export interface AppProps {
  readonly client: MailClient;
  readonly services: AppServices;
  readonly queryClient?: QueryClient;
}

export function App({ client, services, queryClient: providedQueryClient }: AppProps) {
  const [queryClient] = useState(() => providedQueryClient ?? new QueryClient());
  const fontsReady = useRelayFonts();
  return (
    <ClientProvider client={client}>
      <AppServicesProvider services={services}>
        <QueryClientProvider client={queryClient}>
          <SafeAreaProvider initialMetrics={initialWindowMetrics} style={styles.screen}>
            <StatusBar style="light" />
            {fontsReady ? <RootNavigator /> : <View style={styles.screen} />}
          </SafeAreaProvider>
        </QueryClientProvider>
      </AppServicesProvider>
    </ClientProvider>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: palette.bg },
});
