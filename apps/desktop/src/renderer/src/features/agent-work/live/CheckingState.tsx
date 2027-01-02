import { Icon } from '@relay/ui';
import type { WorkState } from './work-state';

export const CHECKING_TEXT = 'Overujem aktuálny stav…';

export const isChecking = ({ detail, problem, fresh }: WorkState): boolean =>
  detail !== null && problem === null && !fresh;

export function CheckingState({ state }: { readonly state: WorkState }) {
  return isChecking(state) ? (
    <p className="cm-topic aw-checking" role="status">
      <Icon name="spinner" size={13} />
      {CHECKING_TEXT}
    </p>
  ) : null;
}
