import type { ChatMessage, ThreadId } from '@relay/shared';
import { create } from 'zustand';

export type LauncherTarget =
  | { readonly kind: 'mail'; readonly threadId: ThreadId }
  | { readonly kind: 'slack'; readonly message: ChatMessage };

export interface LauncherOpening {
  readonly id: number;
  readonly target: LauncherTarget;
}

let lastOpening = 0;

export const useLauncherStore = create<{ readonly opening: LauncherOpening | null }>(() => ({
  opening: null,
}));

export const openLauncher = (target: LauncherTarget): void => {
  lastOpening += 1;
  useLauncherStore.setState({ opening: { id: lastOpening, target } });
};

export const closeLauncher = (): void => {
  useLauncherStore.setState({ opening: null });
};
