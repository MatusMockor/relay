import { type RefObject, useLayoutEffect } from 'react';
import { LaunchStarted } from './launch/LaunchStarted';
import type { LauncherClient } from './launcher-client';
import type { LauncherOpening } from './launcher-store';
import { LauncherForm } from './LauncherForm';
import { offersScope } from './source/launch-scope';
import { useLauncherDialog } from './use-launcher-dialog';

export interface LauncherSessionProps {
  readonly client: LauncherClient;
  readonly opening: LauncherOpening;
  readonly shortcut: RefObject<(() => void) | null>;
  readonly onClose: () => void;
}

export function LauncherSession({ client, opening, shortcut, onClose }: LauncherSessionProps) {
  const model = useLauncherDialog(client, opening);
  const { phase, startByShortcut } = model;
  useLayoutEffect(() => {
    shortcut.current = startByShortcut;
    return () => {
      shortcut.current = null;
    };
  });
  return phase.name === 'started' ? (
    <LaunchStarted
      text={phase.text}
      url={phase.url}
      choiceSaved={phase.choiceSaved}
      onClose={onClose}
    />
  ) : (
    <LauncherForm model={model} withScope={offersScope(opening.target)} onCancel={onClose} />
  );
}
