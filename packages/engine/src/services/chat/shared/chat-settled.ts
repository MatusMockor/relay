import type { ChatTs } from '@relay/shared/domain';
import type { Clock } from '../../../ports/clock';
import { chatTsOf } from './chat-ts';

const SETTLED_AFTER_MS = 60_000;

export const settledBefore = (clock: Clock): ChatTs =>
  chatTsOf(new Date(clock.now().getTime() - SETTLED_AFTER_MS));
