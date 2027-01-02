import type { AgentWorkRef } from '@relay/shared';
import { flushSync } from 'react-dom';
import { setUi } from '../../../state/ui-store';
import { focusComposer } from '../../messenger/composer/focus-composer';
import { focusDecision } from '../requests/focus-decision';
import { stepWaiting } from '../series/next-waiting';

const reply = (): void => {
  flushSync(() => {
    setUi({ workDocument: null });
  });
  focusComposer();
};

export const workKeyRuns = (work: AgentWorkRef): Readonly<Record<string, () => void>> => ({
  r: reply,
  d: focusDecision,
  j: () => {
    stepWaiting(work, 1);
  },
  k: () => {
    stepWaiting(work, -1);
  },
});
