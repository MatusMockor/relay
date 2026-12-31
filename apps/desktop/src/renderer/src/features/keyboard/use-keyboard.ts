import { splitsInScope } from '@relay/client';
import { useChatEnabled, useSplits } from '@relay/client/react';
import { hasOpenLayer } from '@relay/ui';
import { useEffect, useRef } from 'react';
import { viewOf } from '../../state/folders';
import { undoLast } from '../../state/toast-store';
import { setUi, useUiStore } from '../../state/ui-store';
import { runBackGuards } from '../mail/back-guards';
import { useMailActions } from '../mail/MailActionsProvider';
import { goBack, openRight, toggleRight } from '../mail/navigation';
import { openSearchPalette } from '../search/search-actions';
import { useLayout } from '../shell/use-layout';
import { useTaskSystemKeys } from '../task-systems/use-task-system-keys';
import { PRIORITY_CHORD_KEY } from '../tasks/priority-keys';
import { usePriorityChord } from '../tasks/use-priority-chord';
import { isControlTarget } from './focus-target';
import { isTyping } from './key-handlers';
import { claimRun, runOfKey } from './key-run';
import { keyPlaceOf } from './key-place';
import { claimWith, type KeyStep } from './key-step';
import { useGoKeys } from './use-go-keys';
import { useMailKeys } from './use-mail-keys';
import { useModifierKeys } from './use-modifier-keys';

const askAi = (): void => {
  openRight('ai');
  setTimeout(() => document.getElementById('chat-q')?.focus(), 0);
};

const isLeftToControl = (event: KeyboardEvent): boolean => {
  if (event.key === 'Tab') {
    return isControlTarget(event.target);
  }
  return (event.key === 'Enter' || event.key === ' ') && event.target instanceof HTMLButtonElement;
};

const inMailTasks = (): boolean => {
  const state = useUiStore.getState();
  return keyPlaceOf(state) === 'mail' && viewOf(state.folder) === 'tasks';
};

const useViewKeys = (): KeyStep => {
  const scope = useUiStore((state) => state.scope);
  const splits = splitsInScope(useSplits().data ?? [], scope);
  const layout = useLayout();
  const { current } = useMailActions();
  const go = useGoKeys(splits, useChatEnabled());
  const taskSystemKeys = useTaskSystemKeys();
  const priorityChord = usePriorityChord();
  const mailRun = useMailKeys(splits);
  const shellRuns = {
    Escape: () => {
      runBackGuards();
      goBack();
    },
    z: undoLast,
    a: askAi,
    '/': openSearchPalette,
    '?': () => {
      setUi({ overlay: { kind: 'shortcuts' } });
    },
    i: toggleRight,
    '[': () => {
      setUi({ leftUser: !layout.leftVisible });
    },
    g: go.arm,
  };
  return (event, claim) => {
    if (go.step(event, claim) || taskSystemKeys(event, claim)) {
      return true;
    }
    if (priorityChord.consume(event, current?.kind === 'thread' ? current.thread : null, claim)) {
      return true;
    }
    if (event.key.toLowerCase() === PRIORITY_CHORD_KEY && inMailTasks()) {
      claim(priorityChord.arm);
      return true;
    }
    return claimRun(mailRun(event) ?? runOfKey(shellRuns, event.key), claim);
  };
};

export const useKeyboard = (): void => {
  const modifierKeys = useModifierKeys();
  const viewKeys = useViewKeys();
  const handler = useRef<(event: KeyboardEvent) => void>(() => undefined);
  handler.current = (event) => {
    if (event.defaultPrevented || hasOpenLayer()) {
      return;
    }
    const claim = claimWith(event);
    if (modifierKeys(event, claim)) {
      return;
    }
    if (isTyping(event.target) || event.metaKey || event.ctrlKey || event.altKey) {
      return;
    }
    if (isLeftToControl(event)) {
      return;
    }
    viewKeys(event, claim);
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
