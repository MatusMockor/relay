import type { LaunchDraft } from '../draft/launch-draft';
import type { InteractionResponse } from './interaction-response';

export interface DraftClick {
  response: InteractionResponse;
  draft: LaunchDraft;
  value: string;
}

export type SlowWork = (() => Promise<void>) | null;
export type ControlHandler = (click: DraftClick) => Promise<SlowWork>;

export const isMachineLoading = ({ picker }: LaunchDraft): boolean =>
  (picker?.pendingEnvironmentId ?? null) !== null;
