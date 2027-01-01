import { ActButton } from '../ActButton';
import { RequestBar } from './RequestBar';
import type { RequestProps } from './request-props';
import { useRequestActions } from './use-request-actions';

export const REVIEW_TEXT = 'Úloha čaká na tvoju kontrolu.';

export function ReviewRequest({ request, blocked }: RequestProps<'review'>) {
  const actions = useRequestActions(request.id, blocked);
  return (
    <RequestBar
      requestId={request.id}
      label="Kontrola úlohy"
      blocked={blocked}
      text={
        <>
          <p className="fg">{REVIEW_TEXT}</p>
          {request.note === undefined ? null : <p className="cm-note">{request.note}</p>}
        </>
      }
    >
      <ActButton
        disabled={actions.locked}
        onClick={() => {
          actions.write('return');
        }}
      >
        Vrátiť na dopracovanie
      </ActButton>
      <ActButton
        variant="primary"
        disabled={actions.locked}
        onClick={() => {
          actions.decide({ kind: 'approve' });
        }}
      >
        Schváliť
      </ActButton>
    </RequestBar>
  );
}
