import { useState } from 'react';
import { useEarlierLaunch } from './launch/use-earlier-launch';
import { useLaunch } from './launch/use-launch';
import type { LauncherClient } from './launcher-client';
import { ALREADY_RUNNING_TEXT } from './launcher-labels';
import type { LauncherOpening } from './launcher-store';
import { toLauncherChoice } from './picker/choice';
import { usePicker } from './picker/use-picker';
import type { LaunchScope } from './source/launch-scope';
import { useLauncherDraft } from './source/use-launcher-draft';

export const useLauncherDialog = (client: LauncherClient, opening: LauncherOpening) => {
  const [scope, setScope] = useState<LaunchScope>('message');
  const [remember, setRemember] = useState(false);
  const draft = useLauncherDraft(client, opening, scope);
  const draftId = draft.data?.draftId ?? null;
  const picker = usePicker(client, opening.id, draftId);
  const earlier = useEarlierLaunch(client, draftId);
  const launch = useLaunch(client, earlier.markUnsettled);
  const { phase } = launch;
  const launching = phase.name === 'launching';
  const picked = picker.proposal?.choice ?? null;
  const choice = picked === null ? null : toLauncherChoice(picked);
  const startable =
    draftId !== null && choice !== null && earlier.checked && !earlier.checking && !launching;
  const start = (request: { readonly remember: boolean; readonly repeat: boolean }) => {
    if (!startable || earlier.unsettled !== request.repeat) {
      return;
    }
    setRemember(request.remember);
    launch.start({ ...request, draftId, choice, projectTitle: picked?.project?.title ?? '' });
  };
  const already =
    earlier.runningUrl === null
      ? null
      : { text: ALREADY_RUNNING_TEXT, url: earlier.runningUrl, choiceSaved: true };
  return {
    scope,
    draft,
    picker,
    earlier,
    phase,
    launching,
    startable,
    started: phase.name === 'started' ? phase : already,
    changeScope: (next: LaunchScope) => {
      launch.reset();
      setScope(next);
    },
    start: (withRemember: boolean) => {
      start({ remember: withRemember, repeat: false });
    },
    startAnyway: () => {
      start({ remember, repeat: true });
    },
    verify: () => {
      launch.reset();
      earlier.verify();
    },
  };
};

export type LauncherDialogModel = ReturnType<typeof useLauncherDialog>;
