import { useState } from 'react';
import { useLaunch } from './launch/use-launch';
import type { LauncherClient } from './launcher-client';
import type { LauncherOpening } from './launcher-store';
import { toLauncherChoice } from './picker/choice';
import { usePicker } from './picker/use-picker';
import type { LaunchScope } from './source/launch-scope';
import { useLauncherDraft } from './source/use-launcher-draft';

export const useLauncherDialog = (client: LauncherClient, opening: LauncherOpening) => {
  const [scope, setScope] = useState<LaunchScope>('message');
  const draft = useLauncherDraft(client, opening, scope);
  const draftId = draft.data?.draftId ?? null;
  const picker = usePicker(client, opening.id, draftId);
  const launch = useLaunch(client);
  const { phase } = launch;
  const launching = phase.name === 'launching';
  const locked = phase.name === 'failed' && phase.locked;
  const picked = picker.proposal?.choice ?? null;
  const choice = picked === null ? null : toLauncherChoice(picked);
  const startable =
    draftId !== null && choice !== null && !launching && !locked && phase.name !== 'started';
  return {
    scope,
    draft,
    picker,
    phase,
    launching,
    locked,
    startable,
    changeScope: (next: LaunchScope) => {
      launch.reset();
      setScope(next);
    },
    start: (remember: boolean) => {
      if (!startable) {
        return;
      }
      launch.start({ draftId, choice, remember, projectTitle: picked?.project?.title ?? '' });
    },
    verify: () => {
      if (phase.name !== 'failed') {
        return;
      }
      launch.start(phase.request);
    },
  };
};

export type LauncherDialogModel = ReturnType<typeof useLauncherDialog>;
