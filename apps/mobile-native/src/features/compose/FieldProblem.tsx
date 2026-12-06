import { useEffect } from 'react';
import { AccessibilityInfo, StyleSheet, Text } from 'react-native';
import { palette } from '../../theme/palette';
import { typography } from '../../theme/typography';

export interface FieldProblemProps {
  readonly text: string;
  readonly tone?: 'problem' | 'notice';
}

export function FieldProblem({ text, tone = 'problem' }: FieldProblemProps) {
  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(text);
  }, [text]);
  return (
    <Text
      accessibilityLiveRegion="polite"
      style={[styles.text, tone === 'problem' ? styles.problem : styles.notice]}
    >
      {text}
    </Text>
  );
}

const styles = StyleSheet.create({
  text: { ...typography.caption, paddingHorizontal: 20, paddingBottom: 10 },
  problem: { color: palette.bad },
  notice: { color: palette.warn },
});
