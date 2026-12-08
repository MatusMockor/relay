import { type Paragraph, paragraphsOf, textParts } from '@relay/client/mobile';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useAppServices } from '../../app/app-services';
import { palette } from '../../theme/palette';
import { typography } from '../../theme/typography';
import { openExternal } from './open-external';

function Line({ text }: { readonly text: string }) {
  const { urls } = useAppServices();
  return textParts(text).map((part, index) =>
    part.link ? (
      <Text
        key={index}
        accessibilityRole="link"
        onPress={() => {
          openExternal(urls, part.text);
        }}
        style={styles.link}
      >
        {part.text}
      </Text>
    ) : (
      part.text
    ),
  );
}

function Paragraphs({ paragraphs }: { readonly paragraphs: readonly Paragraph[] }) {
  return paragraphs.map((lines, index) => (
    <Text key={index} style={styles.paragraph}>
      {lines.map((line, lineIndex) => (
        <Text key={lineIndex}>
          {lineIndex > 0 ? '\n' : null}
          <Line text={line} />
        </Text>
      ))}
    </Text>
  ));
}

export function PlainTextBody({ text }: { readonly text: string }) {
  const [showQuoted, setShowQuoted] = useState(false);
  const own = paragraphsOf(text, false);
  const quoted = paragraphsOf(text, true);
  const foldable = quoted.length > 0 && own.length > 0;
  const foldLabel = showQuoted ? 'Skryť citovaný text' : 'Zobraziť citovaný text';
  return (
    <View style={styles.body}>
      <Paragraphs paragraphs={own} />
      {foldable ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={foldLabel}
          accessibilityState={{ expanded: showQuoted }}
          onPress={() => {
            setShowQuoted((shown) => !shown);
          }}
          style={styles.fold}
        >
          <Text style={styles.foldLabel}>{foldLabel}</Text>
        </Pressable>
      ) : null}
      {quoted.length > 0 && (showQuoted || !foldable) ? (
        <View style={styles.quote}>
          <Paragraphs paragraphs={quoted} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: 12 },
  paragraph: { ...typography.body, color: palette.fg2 },
  link: { color: palette.accent, textDecorationLine: 'underline' },
  fold: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  foldLabel: { ...typography.label, color: palette.accent },
  quote: { gap: 12, paddingLeft: 12, borderLeftWidth: 2, borderLeftColor: palette.line },
});
