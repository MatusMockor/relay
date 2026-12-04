import { useEffect } from 'react';
import { AccessibilityInfo, StyleSheet, Text, View } from 'react-native';
import { palette } from '../../theme/palette';
import { typography } from '../../theme/typography';

export interface ConnectionProblemsProps {
  readonly messages: readonly string[];
}

export function ConnectionProblems({ messages }: ConnectionProblemsProps) {
  useEffect(() => {
    if (messages.length > 0) {
      AccessibilityInfo.announceForAccessibility(messages.join(' '));
    }
  }, [messages]);
  if (messages.length === 0) {
    return null;
  }
  return (
    <View style={styles.panel} accessibilityRole="alert">
      <View style={styles.marker} />
      <View style={styles.messages}>
        {messages.map((message) => (
          <Text key={message} style={styles.message}>
            {message}
          </Text>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    flexDirection: 'row',
    gap: 12,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 122, 122, 0.35)',
    backgroundColor: 'rgba(255, 122, 122, 0.08)',
  },
  marker: { width: 3, borderRadius: 2, backgroundColor: palette.bad },
  messages: { flex: 1, gap: 6 },
  message: { ...typography.body, fontSize: 15, lineHeight: 21, color: palette.fg },
});
