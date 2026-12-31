import { composeOverlay } from '../../state/compose-overlay';
import { isSourceVisible, type MenuCommand, type SettingsSection } from '@relay/shared';
import { hasOpenLayer } from '@relay/ui';
import { useFolderEdit } from '../folders/edit/folder-edit-store';
import { pressHistory } from '../history/step-history';
import { isTyping } from '../keyboard/key-handlers';
import { selectScope } from '../mail/navigation';
import { syncMail } from '../mail/sync-mail';
import type { Platform } from '../../platform/Platform';
import { useSessionStore } from '../../session/session-store';
import { showToast } from '../../state/toast-store';
import { setUi, useUiStore } from '../../state/ui-store';
import { openAboutUnlessBusy } from './open-about';

type Settings = Pick<Platform, 'deviceSettings'>;

const MAIL_HIDDEN = 'Pošta je skrytá, zobrazíš ju v Zdrojoch';

const composing = (): boolean => useUiStore.getState().overlay?.kind === 'compose';

const openSettingsUnlessComposing = (section: SettingsSection): void => {
  if (composing()) {
    return;
  }
  setUi({ overlay: { kind: 'settings', section, adding: false } });
};

const namingFolder = (): boolean =>
  useFolderEdit.getState().edit !== null && isTyping(document.activeElement);

const busy = (): boolean => composing() || hasOpenLayer() || namingFolder();

const isMailVisible = (platform: Settings): Promise<boolean> =>
  platform.deviceSettings().then(
    (settings) => isSourceVisible(settings, 'mail'),
    () => true,
  );

export const composeUnlessBusy = (overlay = composeOverlay({})): void => {
  if (busy()) {
    return;
  }
  setUi({ overlay });
};

const composeWhenMailVisible = async (settings: Settings): Promise<void> => {
  if (busy()) {
    return;
  }
  const overlay = composeOverlay({});
  const { services } = useSessionStore.getState();
  const visible = await isMailVisible(settings);
  if (useSessionStore.getState().services !== services) {
    return;
  }
  if (!visible) {
    showToast(MAIL_HIDDEN);
    return;
  }
  composeUnlessBusy(overlay);
};

export const menuCommandAction = (command: MenuCommand, settings: Settings): (() => void) => {
  if (command.command === 'open-settings') {
    return () => {
      openSettingsUnlessComposing(command.section);
    };
  }
  if (command.command === 'compose') {
    return () => {
      void composeWhenMailVisible(settings);
    };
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
