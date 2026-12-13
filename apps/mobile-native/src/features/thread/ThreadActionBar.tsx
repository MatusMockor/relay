import type { ThreadActionId } from '@relay/client/mobile';
import type { ThreadDetail } from '@relay/shared';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { ThreadOrigin } from '../../navigation/routes';
import { palette } from '../../theme/palette';
import { ThreadBarReply } from './ThreadBarReply';
import { ThreadBarTool } from './ThreadBarTool';
import { useBarBusy } from './use-bar-busy';
import { useThreadBarActions } from './use-thread-bar-actions';
import { type ThreadCommand, type ThreadCommands, useThreadCommands } from './use-thread-commands';

export interface ThreadActionBarProps {
  readonly detail: ThreadDetail;
  readonly origin: ThreadOrigin;
}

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
  const press = (action: ThreadActionId) => () => {
    runOnce(commandOf(commands, action));
  };
  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 8) }]}>
      {actions.map((action) =>
        action === 'reply' ? (
          <ThreadBarReply key={action} busy={busy} onPress={press(action)} />
        ) : (
          <ThreadBarTool key={action} action={action} busy={busy} onPress={press(action)} />
        ),
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingTop: 6,
    paddingHorizontal: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: palette.line,
    backgroundColor: palette.bg,
  },
});
