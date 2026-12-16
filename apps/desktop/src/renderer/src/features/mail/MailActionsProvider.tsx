import { createContext, type ReactNode, type RefObject, useContext, useMemo, useRef } from 'react';
import { type ComposeCommands, useComposeCommands } from './use-compose-commands';
import { type SelectionModel, useSelection } from './use-selection';
import { type ThreadComposeCommands, useThreadCompose } from './use-thread-compose';
import { type ThreadCommands, useThreadCommands } from './use-thread-commands';

export interface MailCommands {
  readonly thread: ThreadCommands;
  readonly compose: ComposeCommands & ThreadComposeCommands;
}

export interface MailActions extends SelectionModel, MailCommands {}

const MailActionsContext = createContext<MailActions | null>(null);
const MailCommandsContext = createContext<MailCommands | null>(null);

const stableCommands = (ref: RefObject<MailCommands>): MailCommands => ({
  thread: {
    markDone: (...args) => {
      ref.current.thread.markDone(...args);
    },
    toggleSpam: (...args) => {
      ref.current.thread.toggleSpam(...args);
    },
    remind: (...args) => {
      ref.current.thread.remind(...args);
    },
    moveTo: (...args) => {
      ref.current.thread.moveTo(...args);
    },
    trash: (...args) => {
      ref.current.thread.trash(...args);
    },
    markRead: (...args) => {
      ref.current.thread.markRead(...args);
    },
    markUnread: (...args) => {
      ref.current.thread.markUnread(...args);
    },
  },
  compose: {
    startReply: (...args) => {
      ref.current.compose.startReply(...args);
    },
    saveReplyDraft: (...args) => ref.current.compose.saveReplyDraft(...args),
    sendReply: (...args) => {
      ref.current.compose.sendReply(...args);
    },
    sendNew: (...args) => {
      ref.current.compose.sendNew(...args);
    },
    replyAll: (...args) => {
      ref.current.compose.replyAll(...args);
    },
    forward: (...args) => {
      ref.current.compose.forward(...args);
    },
  },
});

export function MailActionsProvider({ children }: { readonly children: ReactNode }) {
  const selection = useSelection();
  const thread = useThreadCommands(selection.items);
  const composeCommands = useComposeCommands(selection.items);
  const threadCompose = useThreadCompose();
  const latest = useRef<MailCommands>({
    thread,
    compose: { ...composeCommands, ...threadCompose },
  });
  latest.current = { thread, compose: { ...composeCommands, ...threadCompose } };
  const commands = useMemo(() => stableCommands(latest), []);
  const actions = useMemo<MailActions>(
    () => ({ ...selection, ...commands }),
    [selection, commands],
  );
  return (
    <MailCommandsContext.Provider value={commands}>
      <MailActionsContext.Provider value={actions}>{children}</MailActionsContext.Provider>
    </MailCommandsContext.Provider>
  );
}

export const useMailCommands = (): MailCommands => {
  const value = useContext(MailCommandsContext);
  if (value === null) {
    throw new Error('MailActionsProvider chýba');
  }
  return value;
};

export const useMailActions = (): MailActions => {
  const value = useContext(MailActionsContext);
  if (value === null) {
    throw new Error('MailActionsProvider chýba');
  }
  return value;
};
