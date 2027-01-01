import { ActButton } from '../ActButton';
import { Markdown } from '../markdown/Markdown';
import { RequestBar } from './RequestBar';
import type { RequestProps } from './request-props';
import { useRequestActions } from './use-request-actions';

export function QuestionRequest({ request, blocked }: RequestProps<'question'>) {
  const actions = useRequestActions(request.id, blocked);
  return (
    <RequestBar
      requestId={request.id}
      label="Otázka"
      blocked={blocked}
      text={<Markdown text={request.text} />}
    >
      {request.options.map(({ id, label }) => (
        <ActButton
          key={id}
          className="aw-option"
          disabled={actions.locked}
          onClick={() => {
            actions.decide({ kind: 'answer', optionIds: [id] });
          }}
        >
          {label}
        </ActButton>
      ))}
      {request.allowsText ? (
        <ActButton
          disabled={actions.locked}
          onClick={() => {
            actions.write('answer');
          }}
        >
          {request.options.length === 0 ? 'Odpovedať' : 'Vlastná odpoveď'}
        </ActButton>
      ) : null}
    </RequestBar>
  );
}
