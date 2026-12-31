import type { SourceKey } from '@relay/shared';
import { useId } from 'react';
import { SOURCE_GROUPS, type SourceGroup } from './source-catalog';
import { SourceRow } from './SourceRow';
import { useHideSource } from './use-hide-source';
import { useSourceStates } from './use-source-states';

export function SourcesView() {
  const states = useSourceStates();
  const { hiddenSources, pending, setHidden } = useHideSource();
  const baseId = useId();
  const isHidden = (source: SourceKey): boolean => hiddenSources.includes(source);
  const isAnyConnected = Object.values(states).some(({ kind }) =>
    ['connected', 'checking', 'problem'].includes(kind),
  );
  const groups: readonly SourceGroup[] = [
    ...SOURCE_GROUPS.map(({ title, sources }) => ({
      title,
      sources: sources.filter((source) => !isHidden(source)),
    })),
    { title: 'Skryté', sources: hiddenSources },
  ].filter(({ sources }) => sources.length > 0);
  return (
    <div className="a-list" role="region" aria-label="Zdroje">
      <div className="cn-page">
        <h1>Čo chceš sledovať v Relay?</h1>
        <p className="cn-intro">
          {isAnyConnected
            ? 'Tu pripojíš ďalší zdroj alebo zmeníš nastavenie toho, ktorý už máš.'
            : 'Začni jedným zdrojom. Ďalšie môžeš kedykoľvek pripojiť vľavo.'}
        </p>
        {groups.map(({ title, sources }) => (
          <section key={title} aria-labelledby={`${baseId}-${title}`}>
            <h2 id={`${baseId}-${title}`}>{title}</h2>
            <ul>
              {sources.map((source) => (
                <SourceRow
                  key={source}
                  source={source}
                  state={states[source]}
                  hidden={isHidden(source)}
                  pending={pending}
                  onHide={(hidden) => {
                    void setHidden(source, hidden);
                  }}
                />
              ))}
            </ul>
          </section>
        ))}
        <p className="cn-foot">
          {hiddenSources.length === 0
            ? 'Zdroje môžeš neskôr skryť alebo znova zobraziť.'
            : 'Skryté zdroje sa nezobrazujú v ľavom paneli ani na stránke Na rade.'}
        </p>
      </div>
    </div>
  );
}
