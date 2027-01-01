import { SOURCE_NAME } from '../../agents/source-meta';
import { ActButton } from '../ActButton';
import { useOpenedWork } from '../work-context';
import { RequestBar } from './RequestBar';
import type { RequestProps } from './request-props';
import { useRequestActions } from './use-request-actions';
import { fitsInline, visibleCommand } from './visible-command';

export function PermissionRequest({ request, blocked }: RequestProps<'permission'>) {
  const { work } = useOpenedWork();
  const actions = useRequestActions(request.id, blocked);
  const command = request.command === null ? null : visibleCommand(request.command);
  const inline = command !== null && fitsInline(command);
  return (
    <RequestBar
      requestId={request.id}
      label="Žiadosť o povolenie"
      blocked={blocked}
      text={
        <div className="cm-body">
          <p>
            <b>{SOURCE_NAME[work.source]} žiada o povolenie</b> {visibleCommand(request.text)}{' '}
            {inline ? <code>{command}</code> : null}
          </p>
          {command === null || inline ? null : (
            <pre tabIndex={0} aria-label="Príkaz">
              <code>{command}</code>
            </pre>
          )}
        </div>
      }
    >
      <ActButton
        disabled={actions.locked}
        onClick={() => {
          actions.decide({ kind: 'deny' });
        }}
      >
        Zamietnuť
      </ActButton>
      <ActButton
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
