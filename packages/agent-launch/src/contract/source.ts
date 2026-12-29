export type SourceKind = 'discord' | 'slack' | 'mail';

export interface SourceAttachment {
  name: string;
  mimeType: string;
  sizeBytes: number;
  url: string;
}

export interface SourceMessage {
  id: string;
  author: string;
  sentAt: string;
  text: string;
  url: string | null;
  repliedTo: { author: string; text: string } | null;
  attachments: SourceAttachment[];
}

export interface SourceContainer {
  kind: SourceKind;
  workspaceId: string | null;
  containerId: string;
  name: string | null;
  url: string | null;
}
