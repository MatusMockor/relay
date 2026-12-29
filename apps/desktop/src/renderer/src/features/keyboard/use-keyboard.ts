import { splitsInScope } from '@relay/client';
import { queryKeys, useChatEnabled, useSplits } from '@relay/client/react';
import type { ThreadDetail } from '@relay/shared';
import { hasOpenLayer } from '@relay/ui';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { openKeyOf } from '../../state/open-item';
import { undoLast } from '../../state/toast-store';
import { type RightTab, setUi, useUiStore } from '../../state/ui-store';
import { centerRect, rectOf } from '../folders/rect';
import { runBackGuards } from '../mail/back-guards';
import { useMailActions } from '../mail/MailActionsProvider';
import {
  goBack,
  moveSelection,
  openRight,
  selectFolder,
  selectScope,
  toggleRight,
} from '../mail/navigation';
import { useOpenItem } from '../mail/use-open-item';
import { openSearchPalette } from '../search/search-actions';
import { isSearchShortcut } from '../search/search-shortcut';
import { useAccountsModel } from '../mail/use-accounts-model';
import { splitGKey } from '../shell/split-keys';
import { useLayout } from '../shell/use-layout';
import { useStepThread } from '../shell/use-step-thread';
import { PRIORITY_CHORD_KEY } from '../tasks/priority-keys';
import { usePriorityChord } from '../tasks/use-priority-chord';
import { useTaskSystemKeys } from '../task-systems/use-task-system-keys';
import {
  cycleFolder,
  gFolder,
  isTyping,
  scopeForDigit,
  suggestionAt,
  tabFolders,
} from './key-handlers';
import { isControlTarget } from './focus-target';
import { focusComposer } from '../messenger/composer/focus-composer';

const TABS: readonly RightTab[] = ['contact', 'ai', 'calendar'];
const G_WINDOW_MS = 1_500;

export const useKeyboard = (): void => {
  const actions = useMailActions();
  const openItem = useOpenItem();
  const step = useStepThread();
  const model = useAccountsModel();
  const layout = useLayout();
  const queryClient = useQueryClient();
  const scope = useUiStore((state) => state.scope);
  const splits = splitsInScope(useSplits().data ?? [], scope);
  const chat = useChatEnabled();
  const gAt = useRef(0);
  const priorityChord = usePriorityChord();
  const taskSystemKeys = useTaskSystemKeys();
  const handler = useRef<(event: KeyboardEvent) => void>(() => undefined);
  handler.current = (event: KeyboardEvent) => {
    if (event.defaultPrevented || hasOpenLayer()) {
      return;
    }
    const ui = useUiStore.getState();
    const mod = event.metaKey || event.ctrlKey;
    const inThread = openKeyOf(ui) !== null;
    const current = actions.current;
    const thread = current?.kind === 'thread' ? current.thread : null;
    const claim = (run: () => void) => {
      event.preventDefault();
      run();
    };
    if (mod && event.key.toLowerCase() === 'k') {
      claim(() => {
        setUi({ overlay: { kind: 'palette' } });
      });
      return;
    }
    if (isSearchShortcut(event)) {
      claim(openSearchPalette);
      return;
    }
    if (mod && event.key === ',') {
      claim(() => {
        setUi({ overlay: { kind: 'settings', section: 'accounts', adding: false } });
      });
      return;
    }
    if (event.altKey && !mod && /^Digit[123]$/.test(event.code)) {
      claim(() => {
        openRight(TABS[Number(event.code.slice(5)) - 1] ?? 'contact');
      });
      return;
    }
    if (mod && !event.altKey && !event.shiftKey && /^Digit[0-9]$/.test(event.code)) {
      const target = scopeForDigit(
        Number(event.code.slice(5)),
        model.accounts.map((account) => account.id),
      );
      if (target !== null) {
        claim(() => {
          selectScope(target);
        });
      }
      return;
    }
    if (isTyping(event.target) || mod || event.altKey) {
      return;
    }
    if ((event.key === 'Enter' || event.key === ' ') && event.target instanceof HTMLButtonElement) {
      return;
    }
    const inConversation = ui.openConversationId !== null || ui.folder.kind === 'chatConversation';
    if (event.key === 'Tab' && (inConversation || isControlTarget(event.target))) {
      return;
    }
    if (gAt.current > 0 && Date.now() - gAt.current < G_WINDOW_MS) {
      gAt.current = 0;
      const key = event.key.toLowerCase();
      const split = splits.find((item) => splitGKey(item, chat)?.toLowerCase() === key);
      const folder =
        gFolder(key, chat) ??
        (split === undefined ? undefined : { kind: 'inbox' as const, splitId: split.id });
      if (folder !== undefined) {
        claim(() => {
          selectFolder(folder);
        });
      }
      return;
    }
    gAt.current = 0;
    if (taskSystemKeys(event, claim)) {
      return;
    }
    if (priorityChord.consume(event, thread, claim)) {
      return;
    }
    const detail =
      ui.openThreadId === null
        ? undefined
        : queryClient.getQueryData<ThreadDetail>(queryKeys.thread(ui.openThreadId));
    const move = (delta: number) => {
      if (inThread) {
        step(delta);
        return;
      }
      moveSelection(actions.items, delta);
    };
    const openCurrent = () => {
      if (!inThread && ui.folder.kind !== 'chatConversation') {
        openItem(current);
      }
    };
    const map: Record<string, () => void> = {
      j: () => {
        move(1);
      },
      ArrowDown: () => {
        move(1);
      },
      k: () => {
        move(-1);
      },
      ArrowUp: () => {
        move(-1);
      },
      Enter: openCurrent,
      o: openCurrent,
      Escape: () => {
        runBackGuards();
        goBack();
      },
      e: () => {
        if (current?.kind === 'conversation') {
          actions.conversation.markRead(current);
          return;
        }
        actions.thread.markDone(current);
      },
      h: () => {
        if (thread === null) {
          return;
        }
        const time = document.querySelector(`[data-row="${thread.id}"] time`);
        setUi({
          overlay: {
            kind: 'remind',
            threadId: thread.id,
            anchor: time === null ? centerRect() : rectOf(time),
          },
        });
      },
      v: () => {
        if (thread !== null) {
          setUi({ overlay: { kind: 'move', threadId: thread.id } });
        }
      },
      l: () => {
        if (thread !== null) {
          setUi({ overlay: { kind: 'labels', threadId: thread.id } });
        }
      },
      r: () => {
        if (inConversation) {
          focusComposer();
          return;
        }
        if (thread !== null) {
          actions.compose.startReply(thread.id, thread.accountId);
        }
      },
      R: () => {
        if (thread !== null) {
          actions.compose.replyAll(thread.id);
        }
      },
      f: () => {
        if (thread !== null) {
          actions.compose.forward(thread.id);
        }
      },
      z: undoLast,
      a: () => {
        openRight('ai');
        setTimeout(() => document.getElementById('chat-q')?.focus(), 0);
      },
      '/': openSearchPalette,
      '?': () => {
        setUi({ overlay: { kind: 'shortcuts' } });
      },
      '#': () => {
        actions.thread.trash(current);
      },
      '!': () => {
        actions.thread.toggleSpam(current);
      },
      Delete: () => {
        actions.thread.trash(current);
      },
      i: toggleRight,
      '[': () => {
        setUi({ leftUser: !layout.leftVisible });
      },
      g: () => {
        gAt.current = Date.now();
      },
      [PRIORITY_CHORD_KEY]: priorityChord.arm,
      Tab: () => {
        selectFolder(cycleFolder(tabFolders(splits), ui.folder, event.shiftKey ? -1 : 1));
      },
      '1': () => {
        const text = suggestionAt(detail, 0);
        if (inThread && thread !== null && text !== null) {
          actions.compose.startReply(thread.id, thread.accountId, text);
        }
      },
      '2': () => {
        const text = suggestionAt(detail, 1);
        if (inThread && thread !== null && text !== null) {
          actions.compose.startReply(thread.id, thread.accountId, text);
        }
      },
      '3': () => {
        const text = suggestionAt(detail, 2);
        if (inThread && thread !== null && text !== null) {
          actions.compose.startReply(thread.id, thread.accountId, text);
        }
      },
    };
    const run =
      map[event.key] ?? (event.key.length === 1 ? map[event.key.toLowerCase()] : undefined);
    if (event.key === 'A') {
      claim(map.a ?? (() => undefined));
      return;
    }
    if (run !== undefined) {
      claim(run);
    }
  };
  useEffect(() => {
    const listener = (event: KeyboardEvent) => {
      handler.current(event);
    };
    document.addEventListener('keydown', listener);
    return () => {
      document.removeEventListener('keydown', listener);
    };
  }, []);
};
