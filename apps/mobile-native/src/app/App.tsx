import type { MailClient } from '@relay/client';
import { ClientProvider } from '@relay/client/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { palette } from '../theme/palette';
import { typography } from '../theme/typography';
import { useRelayFonts } from '../theme/use-fonts';

export function App({ client }: { readonly client: MailClient }) {
  const [queryClient] = useState(() => new QueryClient());
  const fontsReady = useRelayFonts();
  return (
    <ClientProvider client={client}>
      <QueryClientProvider client={queryClient}>
        <StatusBar style="light" />
        <View style={styles.screen}>
          {fontsReady ? <Text style={styles.title}>Relay</Text> : null}
        </View>
      </QueryClientProvider>
    </ClientProvider>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.bg,
  },
  title: { ...typography.title, color: palette.fg },
});
