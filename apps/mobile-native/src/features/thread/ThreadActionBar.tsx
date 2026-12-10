import {
  DELETE_FOREVER_HINT,
  DELETE_FOREVER_LABEL,
  type ThreadActionId,
} from '@relay/client/mobile';
import type { ThreadDetail } from '@relay/shared';
import { Pressable, StyleSheet, Text, type TextStyle, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { ThreadOrigin } from '../../navigation/routes';
import { palette } from '../../theme/palette';
import { typography } from '../../theme/typography';
import { useBarBusy } from './use-bar-busy';
import { useThreadBarActions } from './use-thread-bar-actions';
import { type ThreadCommand, type ThreadCommands, useThreadCommands } from './use-thread-commands';

export interface ThreadActionBarProps {
  readonly detail: ThreadDetail;
  readonly origin: ThreadOrigin;
}

const LABELS: Readonly<Record<ThreadActionId, string>> = {
  done: 'Hotovo',
  remind: 'Pripomenúť',
  return: 'Vrátiť do Doručenej pošty',
  trash: 'Do koša',
  deleteForever: DELETE_FOREVER_LABEL,
  reply: 'Odpovedať',
};

const commandOf = (commands: ThreadCommands, action: ThreadActionId): ThreadCommand => {
  if (action === 'return') {
    return commands.returnToInbox;
  }
  return commands[action];
};

export function ThreadActionBar({ detail, origin }: ThreadActionBarProps) {
  const actions = useThreadBarActions(detail, origin);
  const commands = useThreadCommands(detail.thread.id, origin);
  const { busy, runOnce } = useBarBusy();
  const insets = useSafeAreaInsets();
  if (actions.length === 0) {
    return null;
  }
  return (
    <View style={[styles.bar, { paddingBottom: insets.bottom + 8 }]}>
      {actions.map((action) => (
        <Pressable
          key={action}
          accessibilityRole="button"
          accessibilityLabel={LABELS[action]}
          accessibilityHint={action === 'deleteForever' ? DELETE_FOREVER_HINT : undefined}
          accessibilityState={{ disabled: busy }}
          disabled={busy}
          onPress={() => {
            runOnce(commandOf(commands, action));
          }}
          style={({ pressed }) => [
            styles.button,
            action === 'reply' ? styles.reply : null,
            pressed || busy ? styles.dimmed : null,
          ]}
        >
          <Text
            numberOfLines={2}
            adjustsFontSizeToFit
            minimumFontScale={0.8}
            style={[styles.label, LABEL_STYLES[action] ?? null]}
          >
            {LABELS[action]}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    gap: 8,
    paddingTop: 8,
    paddingHorizontal: 16,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: palette.line,
    backgroundColor: palette.panel,
  },
  button: {
    flexGrow: 1,
    flexBasis: 0,
    minWidth: 44,
    minHeight: 44,
    paddingHorizontal: 4,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: palette.raised,
  },
  reply: { backgroundColor: palette.accent },
  dimmed: { opacity: 0.7 },
  label: {
    ...typography.label,
    fontSize: 14,
    lineHeight: 18,
    fontFamily: typography.title.fontFamily,
    color: palette.fg,
    textAlign: 'center',
  },
  replyLabel: { color: palette.accentInk },
  destructiveLabel: { color: palette.bad },
});

const LABEL_STYLES: Partial<Record<ThreadActionId, TextStyle>> = {
  reply: styles.replyLabel,
  deleteForever: styles.destructiveLabel,
};
