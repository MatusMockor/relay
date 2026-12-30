import type { SourceKey } from '@relay/shared';
import { Button, Status } from '@relay/ui';
import { SOURCE_LABEL } from '../sources/source-names';
import { SOURCE_DESCRIPTION } from './source-catalog';
import { openSourceSettings, openSourceSetup } from './source-connection';
import { SourceLogo } from './SourceLogo';
import type { SourceState } from './source-state';

export const visibilityButtonId = (source: SourceKey): string => `source-visibility-${source}`;

export interface SourceRowProps {
  readonly source: SourceKey;
  readonly state: SourceState;
  readonly hidden: boolean;
  readonly pending: boolean;
  readonly onHide: (hidden: boolean) => void;
}

function SourceAction({ source, state }: Pick<SourceRowProps, 'source' | 'state'>) {
  const name = SOURCE_LABEL[source];
  if (state.kind === 'unavailable' || state.kind === 'loading') {
    return null;
  }
  if (state.kind === 'missing') {
    return (
      <Button
        aria-label={`Pripojiť ${name}`}
        onClick={() => {
          openSourceSetup(source);
        }}
      >
        Pripojiť
      </Button>
    );
  }
  return (
    <Button
      aria-label={`Nastaviť ${name}`}
      onClick={() => {
        openSourceSettings(source);
      }}
    >
      Nastaviť
    </Button>
  );
}

export function SourceRow({ source, state, hidden, pending, onHide }: SourceRowProps) {
  const name = SOURCE_LABEL[source];
  const showsStatus = !hidden && state.kind !== 'missing';
  return (
    <li className="cn-row">
      <span className={`cn-mark src-logo-${source}`}>
        <SourceLogo source={source} size={22} />
      </span>
      <div className="cn-text">
        <div className="cn-name">
          <b>{name}</b>
          {showsStatus ? <Status tone={state.tone} label={state.label} /> : null}
        </div>
        <p>{SOURCE_DESCRIPTION[source]}</p>
        {hidden || state.reason === null ? null : (
          <p className={state.tone === 'bad' ? 'cn-reason bad' : 'cn-reason'}>{state.reason}</p>
        )}
      </div>
      <div className="cn-row-acts">
        <Button
          id={visibilityButtonId(source)}
          variant={hidden ? 'default' : 'ghost'}
          aria-label={`${hidden ? 'Zobraziť' : 'Skryť'} ${name}`}
          aria-disabled={pending}
          onClick={() => {
            if (pending) {
              return;
            }
            onHide(!hidden);
          }}
        >
          {hidden ? 'Zobraziť' : 'Skryť'}
        </Button>
        {hidden ? null : <SourceAction source={source} state={state} />}
      </div>
    </li>
  );
}
