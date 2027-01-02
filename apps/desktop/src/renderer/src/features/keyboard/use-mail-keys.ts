import { queryKeys } from '@relay/client/react';
import type { SplitEntry, ThreadDetail } from '@relay/shared';
import { useQueryClient } from '@tanstack/react-query';
import { openAgentWorkOf } from '../../state/folders';
import { openKeyOf } from '../../state/open-item';
import { setUi, useUiStore } from '../../state/ui-store';
import { workKeyRuns } from '../agent-work/open/work-key-runs';
import { centerRect, rectOf } from '../folders/rect';
import { useMailActions } from '../mail/MailActionsProvider';
import { moveSelection, selectFolder } from '../mail/navigation';
import { useOpenItem } from '../mail/use-open-item';
import { focusComposer } from '../messenger/composer/focus-composer';
import { useStepThread } from '../shell/use-step-thread';
import { cycleFolder, suggestionAt, tabFolders } from './key-handlers';
import { cyclesSplits, keyPlaceOf } from './key-place';
import { digitOf } from './key-step';
import { type KeyRun, runOfKey } from './key-run';

const SUGGESTION_KEYS: ReadonlySet<string> = new Set(['1', '2', '3']);

export type RunOfKey = (event: KeyboardEvent) => KeyRun;

export const useMailKeys = (splits: readonly SplitEntry[]): RunOfKey => {
  const actions = useMailActions();
  const openItem = useOpenItem();
  const step = useStepThread();
  const queryClient = useQueryClient();

  const suggestionRun = (event: KeyboardEvent): KeyRun => {
    const { openThreadId, reply } = useUiStore.getState();
    const { current } = actions;
    if (openThreadId === null || reply?.threadId === openThreadId || current?.kind !== 'thread') {
      return null;
    }
    const detail = queryClient.getQueryData<ThreadDetail>(queryKeys.thread(openThreadId));
    const text = suggestionAt(detail, (digitOf(event) ?? Number(event.key)) - 1);
    const { id, accountId } = current.thread;
    return text === null
      ? null
      : () => {
          actions.compose.startReply(id, accountId, text);
        };
  };

  const threadRuns = (): Readonly<Record<string, () => void>> => {
    const { current } = actions;
    if (current?.kind !== 'thread') {
      return {};
    }
    const { id, accountId } = current.thread;
    return {
      h: () => {
        const time = document.querySelector(`[data-row="${id}"] time`);
        const anchor = time === null ? centerRect() : rectOf(time);
        setUi({ overlay: { kind: 'remind', threadId: id, anchor } });
      },
      v: () => {
        setUi({ overlay: { kind: 'move', threadId: id } });
      },
      l: () => {
        setUi({ overlay: { kind: 'labels', threadId: id } });
      },
      r: () => {
        actions.compose.startReply(id, accountId);
      },
      R: () => {
        actions.compose.replyAll(id);
      },
      f: () => {
        actions.compose.forward(id);
      },
    };
  };

  const itemRuns = (): Readonly<Record<string, () => void>> => {
    const { current } = actions;
    if (current === null) {
      return {};
    }
    if (current.kind === 'conversation') {
      return {
        e: () => {
          actions.conversation.markRead(current);
        },
      };
    }
    const trash = () => {
      actions.thread.trash(current);
    };
    return {
      e: () => {
        actions.thread.markDone(current);
      },
      '!': () => {
        actions.thread.toggleSpam(current);
      },
      '#': trash,
      Delete: trash,
    };
  };

  const listRuns = (): Readonly<Record<string, () => void>> => {
    const state = useUiStore.getState();
    const open = openKeyOf(state) !== null;
    if (!open && state.folder.kind === 'chatConversation') {
      return {};
    }
    const move = (delta: number) => () => {
      if (open) {
        step(delta);
        return;
      }
      moveSelection(actions.items, delta);
    };
    const moves = { j: move(1), ArrowDown: move(1), k: move(-1), ArrowUp: move(-1) };
    if (open) {
      return moves;
    }
    const openCurrent = () => {
      openItem(actions.current);
    };
    return { ...moves, Enter: openCurrent, o: openCurrent };
  };

  return (event) => {
    const state = useUiStore.getState();
    const place = keyPlaceOf(state);
    if (place === 'other') {
      return null;
    }
    if (place === 'agentWork') {
      const work = openAgentWorkOf(state.folder);
      return work === null || event.repeat ? null : runOfKey(workKeyRuns(work), event.key);
    }
    if (event.key === 'Tab') {
      return cyclesSplits(state)
        ? () => {
            selectFolder(cycleFolder(tabFolders(splits), state.folder, event.shiftKey ? -1 : 1));
          }
        : null;
    }
    if (SUGGESTION_KEYS.has(event.key)) {
      return suggestionRun(event);
    }
    const runs = {
      ...listRuns(),
      ...itemRuns(),
      ...threadRuns(),
      ...(place === 'conversation' ? { r: focusComposer } : {}),
    };
    return runOfKey(runs, event.key);
  };
};
