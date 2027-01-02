import type { LauncherOwnSource } from '@relay/shared/domain';
import type { LaunchSource, PreferenceContainer } from './launch-source';

export const OWN_PREFERENCE: PreferenceContainer = {
  kind: 'own',
  id: 'new-work',
  label: 'Nová práca',
};

export const ownLaunchSource = ({ id, text, writtenAt }: LauncherOwnSource): LaunchSource => ({
  container: {
    kind: 'own',
    workspaceId: null,
    containerId: OWN_PREFERENCE.id,
    name: null,
    url: null,
  },
  preference: OWN_PREFERENCE,
  messages: [
    { id, author: 'Ja', sentAt: writtenAt, text, url: null, repliedTo: null, attachments: [] },
  ],
});
