import type { MailClient } from '@relay/client';
import type { RemovalLog } from '../features/accounts/removal-log';
import { type ActionMarks, actionMarkingClient } from '../features/compose/action-marking-client';
import { removalAwareClient } from './removal-aware-client';

export const sessionClient = (
  inner: MailClient,
  marks: ActionMarks,
  removals: RemovalLog,
): MailClient => actionMarkingClient(removalAwareClient(inner, removals), marks);
