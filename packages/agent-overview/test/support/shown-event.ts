import type { AgentWorkEvent } from '@relay/shared/domain';
import type { SourceWorkEvent } from '../../src';

export const shownEvent = (event: SourceWorkEvent): AgentWorkEvent =>
  event.type === 'detail'
    ? { ...event, detail: { ...event.detail, sourceKey: 'source-1' } }
    : event;
