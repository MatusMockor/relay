import { ActButton } from '../ActButton';
import { Markdown } from '../markdown/Markdown';
import { quoted } from '../write/quoted';
import { RequestBar } from './RequestBar';
import type { RequestProps } from './request-props';
import { useRequestActions } from './use-request-actions';

const ACCEPT = 'Potvrdiť';
const REJECT = 'Odmietnuť';

function AgentWords({ act, words }: { readonly act: string; readonly words: string | null }) {
  return words === null || words.trim() === '' || words.trim() === act ? null : (
    <p className="aw-words">{`${act} znamená ${quoted(words)}`}</p>
  );
}

export function ConfirmationRequest({ request, blocked }: RequestProps<'confirmation'>) {
  const actions = useRequestActions(request.id, blocked);
  return (
    <RequestBar
      request={request}
      label="Potvrdenie"
      blocked={blocked}
      text={
        <>
          <Markdown text={request.text} />
          <AgentWords act={ACCEPT} words={request.acceptLabel} />
          <AgentWords act={REJECT} words={request.rejectLabel} />
        </>
      }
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
        {REJECT}
      </ActButton>
      <ActButton
        variant="primary"
        disabled={actions.locked}
        onClick={() => {
          actions.decide({ kind: 'accept' });
        }}
      >
        {ACCEPT}
      </ActButton>
    </RequestBar>
  );
}
