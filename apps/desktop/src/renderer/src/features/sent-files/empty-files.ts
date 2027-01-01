import type { AgentWorkSourceKind } from '@relay/shared';

const isRefused: Readonly<Record<AgentWorkSourceKind, (mimeType: string) => boolean>> = {
  paperclip: () => true,
  hermes: (mimeType) => mimeType.startsWith('image/'),
};

export const isRefusedEmpty = (
  source: AgentWorkSourceKind,
  { size, mimeType }: { readonly size: number; readonly mimeType: string },
): boolean => size === 0 && isRefused[source](mimeType);

export const emptyFile = (name: string): string => `Súbor ${name} je prázdny, nedá sa poslať.`;
