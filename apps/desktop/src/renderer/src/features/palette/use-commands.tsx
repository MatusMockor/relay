import { splitsInScope } from '@relay/client';
import { composeOverlay } from '../../state/compose-overlay';
import { useChatEnabled, useSplits } from '@relay/client/react';
import { Icon, Spark } from '@relay/ui';
import type { ThreadState } from '@relay/shared';
import { useAppContext, useServices } from '../../data/hooks/services-context';
import { useSourceVisible } from '../../data/hooks/use-source-visibility';
import { MOD } from '../../lib/platform-keys';
import { viewOf } from '../../state/folders';
import { setUi, useUiStore } from '../../state/ui-store';
import { centerRect } from '../folders/rect';
import { useMailActions } from '../mail/MailActionsProvider';
import { openRight } from '../mail/navigation';
import { openSearchPalette } from '../search/search-actions';
import { launcherCommand } from '../launcher/launcher-command';
import { useLauncherEnabled } from '../launcher/use-launcher-client';
import { useAccountsModel } from '../mail/use-accounts-model';
import { conversationCommands } from '../sources/conversation-commands';
import { useSourceCommands } from '../sources/use-source-commands';
import { useNewWorkCommands } from '../new-work/use-new-work-commands';
import { useLayout } from '../shell/use-layout';
import { useSetTaskPriority } from '../tasks/use-set-task-priority';
import type { Command } from './command';
import { mailViewCommands } from './mail-view-commands';
import { panelCommands } from './panel-commands';
import { priorityCommands } from './priority-commands';
import { threadComposeCommands } from './thread-compose-commands';
import { threadActionCommands } from './thread-action-commands';
import { scopeCommands } from './scope-commands';
import { accountCommands, settingsCommands } from './settings-commands';

export type { Command } from './command';

const composeCommand: Command = {
  id: 'compose',
  label: 'Napísať novú správu',
  keys: [`${MOD}N`],
  icon: <Icon name="pen" />,
  alias: 'compose nova sprava mail napisat',
  run: () => {
    setUi({ overlay: composeOverlay({}) });
  },
};

const RESTORING_STATES: readonly ThreadState[] = ['done', 'trash', 'spam'];

export const useCommands = (): Command[] => {
  const actions = useMailActions();
  const model = useAccountsModel();
  const scope = useUiStore((state) => state.scope);
  const splits = splitsInScope(useSplits().data ?? [], scope);
  const layout = useLayout();
  const unified = useChatEnabled();
  const sourceCommands = useSourceCommands();
  const newWorkCommands = useNewWorkCommands();
  const { platform } = useAppContext();
  const synced = useServices().mode === 'synced';
  const mail = useSourceVisible('mail');
  const launcher = useLauncherEnabled();
  const current = mail || actions.current?.kind === 'conversation' ? actions.current : null;
  const ctx = current?.kind === 'thread' ? current.thread.subject.slice(0, 38) : undefined;
  const thread = current?.kind === 'thread' ? current.thread : null;
  const inTasks = useUiStore((state) => viewOf(state.folder) === 'tasks');
  const setPriority = useSetTaskPriority();
  const restoring = !inTasks && thread !== null && RESTORING_STATES.includes(thread.state);
  const contextual: Command[] =
    current === null || current.kind === 'conversation'
      ? conversationCommands(current, actions.conversation, platform)
      : [
          {
            id: 'done',
            label: restoring ? 'Vrátiť do Doručenej pošty' : 'Hotovo',
            sub: ctx,
            keys: ['E'],
            icon: <Icon name={restoring ? 'inbox' : 'check'} />,
            alias: 'done archivovat vybavene obnovit',
            run: () => {
              actions.thread.markDone(current);
            },
          },
          ...(thread === null
            ? []
            : [
                {
                  id: 'remind',
                  label: 'Pripomenúť',
                  sub: ctx,
                  keys: ['H'],
                  icon: <Icon name="clock" />,
                  alias: 'snooze odlozit neskor',
                  run: () => {
                    setUi({
                      overlay: { kind: 'remind', threadId: thread.id, anchor: centerRect() },
                    });
                  },
                },
                {
                  id: 'reply',
                  label: 'Odpovedať',
                  sub: ctx,
                  keys: ['R'],
                  icon: <Icon name="reply" />,
                  alias: 'reply napisat',
                  run: () => {
                    actions.compose.startReply(thread.id, thread.accountId);
                  },
                },
                ...threadComposeCommands(thread.id, ctx, actions.compose),
                ...threadActionCommands(thread, ctx, actions.thread),
                ...(launcher ? [launcherCommand(thread, ctx)] : []),
                ...(inTasks ? priorityCommands(thread, ctx, setPriority) : []),
              ]),
          {
            id: 'trash',
            label: 'Do koša',
            sub: ctx,
            keys: ['#'],
            icon: <Icon name="trash" />,
            alias: 'delete zmazat kos vymazat',
            run: () => {
              actions.thread.trash(current);
            },
          },
        ];
  return [
    ...sourceCommands,
    ...(mail ? [composeCommand] : []),
    ...newWorkCommands,
    ...contextual,
    {
      id: 'ask',
      label: 'Spýtať sa AI',
      keys: ['A'],
      icon: <Spark />,
      alias: 'ai claude codex agent otazka chat panel',
      run: () => {
        openRight('ai');
      },
    },
    ...(mail
      ? [...scopeCommands(model), ...accountCommands, ...mailViewCommands(splits, unified)]
      : []),
    ...panelCommands({ leftVisible: layout.leftVisible, rightOpen: layout.rightPanel > 0 }),
    {
      id: 'search',
      label: 'Hľadať všade',
      keys: [`${MOD}F`],
      icon: <Icon name="search" />,
      alias: 'hladat v poste a v slacku search filter zoznam',
      run: openSearchPalette,
    },
    ...settingsCommands(synced),
    {
      id: 'shortcuts',
      label: 'Klávesové skratky',
      keys: ['?'],
      icon: <Icon name="keyboard" />,
      alias: 'shortcuts klavesy pomoc help',
      run: () => {
        setUi({ overlay: { kind: 'shortcuts' } });
      },
    },
  ];
};
