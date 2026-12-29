import type { ChatMessage } from '@relay/shared';
import type { LauncherTarget } from '../launcher-store';

export type LaunchScope = 'message' | 'thread';

const isThreaded = ({ replyCount, threadTs }: ChatMessage): boolean =>
  replyCount > 0 || threadTs !== null;

export const offersScope = (target: LauncherTarget): boolean =>
  target.kind === 'slack' && isThreaded(target.message);
