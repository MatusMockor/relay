import { composeOverlay } from '../../state/compose-overlay';
import type { MenuCommand, SettingsSection } from '@relay/shared';
import { hasOpenLayer } from '@relay/ui';
import { useFolderEdit } from '../folders/edit/folder-edit-store';
import { pressHistory } from '../history/step-history';
import { isTyping } from '../keyboard/key-handlers';
import { selectScope } from '../mail/navigation';
import { syncMail } from '../mail/sync-mail';
import { setUi, useUiStore } from '../../state/ui-store';
import { openAboutUnlessBusy } from './open-about';

const composing = (): boolean => useUiStore.getState().overlay?.kind === 'compose';

const openSettingsUnlessComposing = (section: SettingsSection): void => {
  if (composing()) {
    return;
  }
  setUi({ overlay: { kind: 'settings', section, adding: false } });
};

const namingFolder = (): boolean =>
  useFolderEdit.getState().edit !== null && isTyping(document.activeElement);

const composeUnlessBusy = (): void => {
  if (composing() || hasOpenLayer() || namingFolder()) {
    return;
  }
  setUi({ overlay: composeOverlay({}) });
};

export const menuCommandAction = (command: MenuCommand): (() => void) => {
  if (command.command === 'open-settings') {
    return () => {
      openSettingsUnlessComposing(command.section);
    };
  }
  if (command.command === 'compose') {
    return composeUnlessBusy;
  }
  if (command.command === 'sync-mail') {
    return () => {
      void syncMail();
    };
  }
  if (command.command === 'select-scope') {
    return () => {
      selectScope(command.scope);
    };
  }
  if (command.command === 'navigate-back') {
    return () => {
      pressHistory('back', 'command');
    };
  }
  if (command.command === 'navigate-forward') {
    return () => {
      pressHistory('forward', 'command');
    };
  }
  return openAboutUnlessBusy;
};
