import { ActButton } from '../ActButton';
import { meaningOf } from '../press/meaning';
import { RequestBar } from './RequestBar';
import type { RequestProps } from './request-props';
import { useRequestActions } from './use-request-actions';

export const REVIEW_TEXT = 'Úloha čaká na tvoju kontrolu.';

export function ReviewRequest({ request, blocked }: RequestProps<'review'>) {
  const actions = useRequestActions(request.id, blocked);
  const deciding = actions.note === null;
  return (
    <RequestBar
      request={request}
      label="Kontrola úlohy"
      blocked={blocked}
      text={
        deciding ? (
          <>
            <p className="fg">{REVIEW_TEXT}</p>
            {request.note === undefined ? null : <p className="cm-note">{request.note}</p>}
          </>
        ) : null
      }
    >
      {deciding ? (
        <>
          <ActButton
            meaning={meaningOf('return', request)}
            disabled={actions.locked}
            onClick={() => {
              actions.write('return');
            }}
          >
            Vrátiť na dopracovanie
          </ActButton>
          <ActButton
            meaning={meaningOf('approve', request)}
            variant="primary"
            disabled={actions.locked}
            onClick={() => {
              actions.decide({ kind: 'approve' });
            }}
          >
            Schváliť
          </ActButton>
        </>
      ) : null}
    </RequestBar>
  );
}
