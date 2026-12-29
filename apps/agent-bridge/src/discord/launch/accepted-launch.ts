import { createRequestKey } from '@relay/agent-launch';
import type { AcceptedLaunch, LaunchDraft } from '../draft/launch-draft';
import { toLaunchChoice } from '../picker/choice';
import { isMachineMissing } from '../picker/picker-state';
import { projectTitle } from '../picker/project-label';

export interface StartOptions {
  remember: boolean;
  repeat: boolean;
}

export const isRepeated = ({ earlier, isUnsettled }: LaunchDraft): boolean =>
  isUnsettled || earlier !== null;

export const acceptLaunch = (
  draft: LaunchDraft,
  { remember, repeat }: StartOptions,
): AcceptedLaunch | null => {
  const { picker, container, messages } = draft;
  if (picker === null || picker.pendingEnvironmentId !== null || isMachineMissing(picker)) {
    return null;
  }
  const choice = toLaunchChoice(picker.choice);
  if (choice === null) {
    return null;
  }
  const requestKey = createRequestKey({
    kind: container.kind,
    messageIds: messages.map(({ id }) => id),
    action: choice.action,
    draftId: `${draft.id}:${draft.attempt}`,
  });
  return {
    request: {
      requestKey,
      container,
      messages,
      choice,
      note: null,
      ...(repeat && { repeat }),
      ...(remember && { remember }),
    },
    projectTitle: picker.choice.project ? projectTitle(picker.choice.project) : choice.projectId,
  };
};
