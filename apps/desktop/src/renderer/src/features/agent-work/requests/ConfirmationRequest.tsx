import { ActButton } from '../ActButton';
import { Markdown } from '../markdown/Markdown';
import { RequestBar } from './RequestBar';
import type { RequestProps } from './request-props';
import { useRequestActions } from './use-request-actions';

export function ConfirmationRequest({ request, blocked }: RequestProps<'confirmation'>) {
  const actions = useRequestActions(request.id, blocked);
  return (
    <RequestBar
      requestId={request.id}
      label="Potvrdenie"
      blocked={blocked}
      text={<Markdown text={request.text} />}
    >
      <ActButton
        disabled={actions.locked}
        onClick={() => {
          if (request.rejectNeedsReason) {
            actions.write('reject');
            return;
          }
          actions.decide({ kind: 'reject' });
        }}
      >
        {request.rejectLabel ?? 'Odmietnuť'}
      </ActButton>
      <ActButton
        variant="primary"
        disabled={actions.locked}
        onClick={() => {
          actions.decide({ kind: 'accept' });
        }}
      >
        {request.acceptLabel ?? 'Potvrdiť'}
      </ActButton>
    </RequestBar>
  );
}
