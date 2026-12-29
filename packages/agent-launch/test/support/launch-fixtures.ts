import type { LaunchChoice, LaunchRequest, SourceAttachment, SourceMessage } from '../../src';

export const sourceAttachment = (overrides: Partial<SourceAttachment> = {}): SourceAttachment => ({
  name: 'snimka.png',
  mimeType: 'image/png',
  sizeBytes: 4,
  url: 'https://files.example.test/snimka.png',
  ...overrides,
});

export const sourceMessage = (overrides: Partial<SourceMessage> = {}): SourceMessage => ({
  id: 'message-1',
  author: 'Autor',
  sentAt: '2026-12-29T09:00:00.000Z',
  text: 'Export padá na prázdnom súbore.',
  url: 'https://chat.example.test/channel-1/message-1',
  repliedTo: null,
  attachments: [],
  ...overrides,
});

export const launchRequest = (overrides: Partial<LaunchRequest> = {}): LaunchRequest => ({
  requestKey: 'key-1',
  container: {
    kind: 'slack',
    workspaceId: 'workspace-1',
    containerId: 'channel-1',
    name: 'vyvoj',
    url: 'https://chat.example.test/channel-1',
  },
  messages: [sourceMessage()],
  choice: {
    environmentId: 'env-local',
    projectId: 'project-1',
    folderPath: null,
    instanceId: 'agent-1',
    model: 'model-1',
    action: 'check',
  },
  note: null,
  ...overrides,
});

export const requestWith = (choice: Partial<LaunchChoice>): LaunchRequest => {
  const request = launchRequest();
  return { ...request, choice: { ...request.choice, ...choice } };
};

export const onMac: Partial<LaunchChoice> = {
  environmentId: 'env-mac',
  projectId: 'linked-project-1',
};
