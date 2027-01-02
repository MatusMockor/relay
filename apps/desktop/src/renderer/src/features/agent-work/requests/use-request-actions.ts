import type { AgentWorkDecision } from '@relay/shared';
import { flushSync } from 'react-dom';
import { focusComposer } from '../../messenger/composer/focus-composer';
import { beginReason, leaveReason } from '../composer/reason-draft';
import { useWorkComposer } from '../composer/work-composer-store';
import type { WorkNote } from '../composer/work-drafts';
import { holdsGoneReason, isUnlocked } from '../composer/work-target';
import { useWork } from '../live/work-store';
import { useOpenedWork } from '../work-context';
import { decide } from './decide';
import { useDecision } from './decision-store';

export interface RequestActions {
  readonly locked: boolean;
  readonly busy: boolean;
  readonly note: WorkNote | null;
  readonly decide: (decision: AgentWorkDecision) => void;
  readonly cancel: () => void;
  readonly write: (purpose: WorkNote['purpose'], optionIds?: readonly string[]) => void;
}

export const useRequestActions = (requestId: string, blocked: boolean): RequestActions => {
  const opened = useOpenedWork();
  const { work } = opened;
  const state = useDecision(work, requestId);
  const composer = useWorkComposer(work);
  const { detail } = useWork(work);
  const isHeld = detail !== null && holdsGoneReason(composer, detail);
  const note = composer.note?.requestId === requestId ? composer.note : null;
  const writing = note !== null && !isUnlocked(composer);
  return {
    locked: blocked || writing || (state.kind !== 'idle' && state.kind !== 'failed'),
    busy: writing,
    note,
    decide: (decision) => {
      void decide(opened, requestId, decision);
    },
    cancel: () => {
      flushSync(() => {
        leaveReason(work);
      });
      focusComposer();
    },
    write: (purpose, optionIds = []) => {
      if (isUnlocked(composer) && !isHeld) {
        flushSync(() => {
          beginReason(work, { requestId, purpose, optionIds: [...optionIds] });
        });
      }
      focusComposer();
    },
  };
};
