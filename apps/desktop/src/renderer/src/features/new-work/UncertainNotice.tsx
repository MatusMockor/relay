import type { AgentRun, AgentWorkRef } from '@relay/shared';
import { Button } from '@relay/ui';
import { finishWriting, startAnew, type WorkPhase } from './state/new-work-store';

const lostFilesText = (names: readonly string[]): string =>
  `Relay po reštarte nemá prílohy tohto zadania: ${names.join(', ')}. Prilož ich znova a to isté zadanie sa bude dať poslať.`;

export interface UncertainNoticeProps {
  readonly phase: Extract<WorkPhase, { readonly kind: 'uncertain' }>;
  readonly doubt: string;
  readonly nothingFound: string;
  readonly lostFiles?: readonly string[];
  readonly checkable?: boolean;
  readonly onOpen?: (ref: AgentWorkRef) => void;
}

function FoundRuns({
  runs,
  onOpen,
}: Pick<UncertainNoticeProps, 'onOpen'> & {
  readonly runs: readonly AgentRun[];
}) {
  return (
    <>
      <p>Od odoslania pribudlo:</p>
      <ul className="nw-found">
        {runs.map(({ id, title, work }) => (
          <li key={id}>
            <span title={title}>{title}</span>
            {work === null || onOpen === undefined ? null : (
              <Button
                aria-label={`Otvoriť ${title}`}
                onClick={() => {
                  onOpen(work);
                }}
              >
                Otvoriť
              </Button>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}

export function UncertainNotice({
  phase: { check, message },
  doubt,
  nothingFound,
  lostFiles = [],
  checkable = true,
  onOpen,
}: UncertainNoticeProps) {
  const checked = check.kind === 'done' || check.kind === 'failed';
  const decidable = checked || !checkable;
  return (
    <div className="cm-unsure" role="alert">
      <p>
        <b>Neisté zadanie.</b> {message ?? doubt} Text zostáva uložený.
        {decidable ? '' : ' Najprv to skontroluj.'}
      </p>
      {check.kind === 'failed' ? <p>{`Kontrola sa nepodarila. ${check.message}`}</p> : null}
      {check.kind === 'done' && check.found.length === 0 ? <p>{nothingFound}</p> : null}
      {check.kind === 'done' && check.found.length > 0 ? (
        <FoundRuns runs={check.found} onOpen={onOpen} />
      ) : null}
      {lostFiles.length > 0 ? <p>{lostFilesText(lostFiles)}</p> : null}
      {decidable ? (
        <div className="cm-unsure-f">
          <Button onClick={finishWriting}>Vzniklo, zahodiť text</Button>
          <Button onClick={startAnew}>Upraviť ako nové zadanie</Button>
        </div>
      ) : null}
    </div>
  );
}
