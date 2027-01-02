import type { AgentWorkRequest } from '@relay/shared';
import { ActButton } from '../ActButton';
import { meaningOf } from '../press/meaning';
import { quoted } from '../write/quoted';
import { RequestBar } from './RequestBar';
import { RequestText } from './RequestText';
import type { RequestProps } from './request-props';
import { useRequestActions } from './use-request-actions';

type Confirmation = Extract<AgentWorkRequest, { readonly kind: 'confirmation' }>;

const quotesOf = ({ acceptLabel, rejectLabel }: Confirmation): readonly string[] =>
  (
    [
      ['prijatie', acceptLabel],
      ['odmietnutie', rejectLabel],
    ] as const
  ).flatMap(([act, words]) =>
    words === null || words.trim() === '' ? [] : [`${act} = ${quoted(words)}`],
  );

function AgentWords({ request }: { readonly request: Confirmation }) {
  const quotes = quotesOf(request);
  return quotes.length === 0 ? null : (
    <p className="aw-words">{`Agent k tomu píše: ${quotes.join(', ')}`}</p>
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
          <RequestText text={request.text} />
          <AgentWords request={request} />
        </>
      }
    >
      {actions.note === null ? (
        <>
          <ActButton
            meaning={meaningOf('reject', request)}
            disabled={actions.locked}
            onClick={() => {
              if (request.rejectNeedsReason) {
                actions.write('reject');
                return;
              }
              actions.decide({ kind: 'reject' });
            }}
          >
            Odmietnuť návrh
          </ActButton>
          <ActButton
            meaning={meaningOf('accept', request)}
            variant="primary"
            disabled={actions.locked}
            onClick={() => {
              actions.decide({ kind: 'accept' });
            }}
          >
            Prijať návrh
          </ActButton>
        </>
      ) : null}
    </RequestBar>
  );
}
