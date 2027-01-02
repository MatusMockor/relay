import { ActButton } from '../ActButton';
import { meaningOf } from '../press/meaning';
import { useOpenedWork } from '../work-context';
import { permissionWords } from './permission-words';
import { RequestBar } from './RequestBar';
import type { RequestProps } from './request-props';
import { useRequestActions } from './use-request-actions';
import { fitsInline, visibleCommand } from './visible-command';

export function PermissionRequest({ request, blocked }: RequestProps<'permission'>) {
  const { work } = useOpenedWork();
  const actions = useRequestActions(request.id, blocked);
  const command = request.command === null ? null : visibleCommand(request.command);
  const { title, ending, explanation } = permissionWords(work.source, request.text);
  const inline = command !== null && fitsInline(command);
  return (
    <RequestBar
      request={request}
      label="Žiadosť o povolenie"
      blocked={blocked}
      text={
        <div className="cm-body">
          <p>
            <b>{title}</b> {ending} {inline ? <code>{command}</code> : null}
          </p>
          {explanation === null ? null : <p>{explanation}</p>}
          {command === null || inline ? null : (
            <pre className="aw-command" aria-label="Príkaz">
              <code>{command}</code>
            </pre>
          )}
        </div>
      }
    >
      <ActButton
        meaning={meaningOf('deny', request)}
        disabled={actions.locked}
        onClick={() => {
          actions.decide({ kind: 'deny' });
        }}
      >
        Zamietnuť
      </ActButton>
      <ActButton
        meaning={meaningOf('allowOnce', request)}
        variant="primary"
        disabled={actions.locked}
        onClick={() => {
          actions.decide({ kind: 'allowOnce' });
        }}
      >
        Povoliť raz
      </ActButton>
    </RequestBar>
  );
}
