import type { AgentSourceKind } from '@relay/shared';
import { SOURCE_NAME } from '../../agents/source-meta';
import type { Availability } from './source-availability';

const KEPT = 'Text zadania zostáva uložený.';

export interface AvailabilityNoteProps {
  readonly source: AgentSourceKind;
  readonly availability: Availability;
}

export function AvailabilityNote({ source, availability }: AvailabilityNoteProps) {
  if (availability.kind === 'missing') {
    return (
      <p className="lch-note" role="status">
        {`${SOURCE_NAME[source]} ešte nie je pripojený k Relay. ${KEPT}`}
      </p>
    );
  }
  if (availability.kind === 'signIn' || availability.kind === 'offline') {
    return (
      <p className="nw-bad" role="alert">
        {`${availability.message} ${KEPT}`}
      </p>
    );
  }
  return null;
}
