import { ACTION_LABELS } from '@relay/agent-launch/choice';
import type { ThreadTarget } from '../state/new-work-draft';

export function ThreadTargetLine({ target }: { readonly target: ThreadTarget }) {
  const { title, isScratch, agent, action } = target;
  const place = isScratch ? 'Bez projektu' : title;
  return <p className="lch-lead">{[place, agent, ACTION_LABELS[action]].join(' · ')}</p>;
}
