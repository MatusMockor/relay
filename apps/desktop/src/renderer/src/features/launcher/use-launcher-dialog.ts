import { toLaunchChoice } from '@relay/agent-launch/choice';
import { useState } from 'react';
import { useDefaultModel } from './default-model/use-default-model';
import { useEarlierLaunch } from './launch/use-earlier-launch';
import { useLaunch } from './launch/use-launch';
import type { LauncherClient } from './launcher-client';
import type { LauncherOpening } from './launcher-store';
import { usePicker } from './picker/use-picker';
import type { LaunchScope } from './source/launch-scope';
import { useLauncherDraft } from './source/use-launcher-draft';

export type StartMode = 'first' | 'another' | 'unsettled';

const startModeOf = (unsettled: boolean, started: boolean): StartMode => {
  if (unsettled) {
    return 'unsettled';
  }
  return started ? 'another' : 'first';
};

export const useLauncherDialog = (client: LauncherClient, opening: LauncherOpening) => {
  const [scope, setScope] = useState<LaunchScope>('message');
  const [remember, setRemember] = useState(false);
  const draft = useLauncherDraft(client, opening, scope);
  const draftId = draft.data?.draftId ?? null;
  const defaultModel = useDefaultModel(client);
  const loadOptions = draftId === null ? null : () => client.options(draftId);
  const picker = usePicker(client, opening.id, loadOptions, defaultModel.value);
  const earlier = useEarlierLaunch(client, draftId);
  const launch = useLaunch(client, earlier.learn);
  const { phase } = launch;
  const launching = phase.name === 'launching';
  const mode = startModeOf(earlier.unsettled, earlier.started !== null);
  const project = picker.choice?.project ?? null;
  const choice = picker.choice === null ? null : toLaunchChoice(picker.choice);
  const startable =
    draftId !== null &&
    choice !== null &&
    project !== null &&
    !picker.busy &&
    !picker.projects.formOpen &&
    earlier.checked &&
    !earlier.checking &&
    !launching &&
    phase.name !== 'started';
  const start = (withRemember: boolean) => {
    if (!startable) {
      return;
    }
    setRemember(withRemember);
    launch.start({
      draftId,
      choice,
      remember: withRemember,
      repeat: mode !== 'first',
      project,
    });
  };
  return {
    scope,
    draft,
    picker,
    defaultModel,
    earlier,
    phase,
    launching,
    startable,
    mode,
    start,
    changeScope: (next: LaunchScope) => {
      launch.reset();
      setScope(next);
    },
    startByShortcut: () => {
      if (mode === 'first') {
        start(false);
      }
    },
    startAnyway: () => {
      start(remember);
    },
    verify: () => {
      launch.reset();
      earlier.verify();
    },
  };
};

export type LauncherDialogModel = ReturnType<typeof useLauncherDialog>;
