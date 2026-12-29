import type { LaunchChoice, SourceContainer, SourceMessage } from '@relay/agent-launch';

export const container: SourceContainer = {
  kind: 'discord',
  workspaceId: 'workspace-1',
  containerId: 'channel-1',
  name: 'chyby',
  url: 'https://chat.example.test/channels/1/2',
};

export const choice: LaunchChoice = {
  environmentId: 'env-1',
  projectId: 'project-1',
  folderPath: null,
  instanceId: 'agent-1',
  model: 'model-1',
  action: 'check',
};

export const sourceMessage = (overrides: Partial<SourceMessage> = {}): SourceMessage => ({
  id: 'message-1',
  author: 'Autor',
  sentAt: '2026-12-29T10:00:00.000Z',
  text: 'Export padá',
  url: null,
  repliedTo: null,
  attachments: [],
  ...overrides,
});
