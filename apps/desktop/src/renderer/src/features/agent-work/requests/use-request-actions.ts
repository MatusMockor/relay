import type { AgentWorkDecision } from '@relay/shared';
import { focusComposer } from '../../messenger/composer/focus-composer';
import { patchWorkComposer, useWorkComposer } from '../composer/work-composer-store';
import type { WorkNote } from '../composer/work-drafts';
import { isUnlocked } from '../composer/work-target';
import { useOpenedWork } from '../work-context';
import { decide } from './decide';
import { useDecision } from './decision-store';

export interface RequestActions {
  readonly locked: boolean;
  readonly decide: (decision: AgentWorkDecision) => void;
  readonly write: (purpose: WorkNote['purpose']) => void;
}

export const useRequestActions = (requestId: string, blocked: boolean): RequestActions => {
  const opened = useOpenedWork();
  const { work } = opened;
  const state = useDecision(work, requestId);
  const composer = useWorkComposer(work);
  const writing = composer.note?.requestId === requestId && !isUnlocked(composer);
  return {
    locked: blocked || writing || (state.kind !== 'idle' && state.kind !== 'failed'),
    decide: (decision) => {
      void decide(opened, requestId, decision);
    },
    write: (purpose) => {
      if (isUnlocked(composer)) {
        patchWorkComposer(work, { note: { requestId, purpose }, send: { kind: 'idle' } });
      }
      focusComposer();
    },
  };
};
