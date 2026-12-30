import type { RecipientKind } from '@relay/client';
import type { ComposeAi } from './use-compose-ai';

export interface ComposeShortcutActions {
  readonly send: () => void;
  readonly schedule: () => void;
  readonly dismissWarning: (() => void) | null;
  readonly reveal: (kind: RecipientKind) => void;
  readonly attach: () => void;
  readonly ai: ComposeAi;
}

const SHIFTED: Readonly<Record<string, (actions: ComposeShortcutActions) => void>> = {
  c: (actions) => {
    actions.reveal('cc');
  },
  b: (actions) => {
    actions.reveal('bcc');
  },
  a: (actions) => {
    actions.attach();
  },
};

const isHeldClose = ({ repeat, key, target }: KeyboardEvent): boolean =>
  repeat && (key === 'Escape' || (key === 'Enter' && target instanceof HTMLButtonElement));

export const composeShortcut =
  (actions: ComposeShortcutActions) =>
  (event: KeyboardEvent): boolean => {
    if (isHeldClose(event)) {
      event.preventDefault();
      return true;
    }
    const mod = event.metaKey || event.ctrlKey;
    const key = event.key.toLowerCase();
    if (mod && event.key === 'Enter') {
      event.preventDefault();
      if (event.repeat) {
        return true;
      }
      if (event.shiftKey) {
        actions.schedule();
        return true;
      }
      actions.send();
      return true;
    }
    const shifted = mod && event.shiftKey ? SHIFTED[key] : undefined;
    if (shifted !== undefined) {
      event.preventDefault();
      shifted(actions);
      return true;
    }
    if (mod && key === 'j') {
      event.preventDefault();
      actions.ai.toggle();
      return true;
    }
    if (event.key === 'Escape' && actions.dismissWarning !== null) {
      event.preventDefault();
      actions.dismissWarning();
      return true;
    }
    if (event.key === 'Escape' && actions.ai.open) {
      event.preventDefault();
      actions.ai.close();
      return true;
    }
    return false;
  };
