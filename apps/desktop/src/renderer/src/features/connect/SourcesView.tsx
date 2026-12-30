import { describeError } from '@relay/client';
import { SOURCE_KEYS } from '@relay/shared';
import { Button } from '@relay/ui';
import { useSetSourceHidden, useSourceVisibility } from '../../data/hooks/use-source-visibility';
import { showToast } from '../../state/toast-store';
import { SettingRow } from '../settings/SettingRow';
import { SOURCE_LABEL } from '../sources/source-names';
import { openSourceSetup, useSourceConnections } from './source-connection';

export function SourcesView() {
  const connections = useSourceConnections();
  const { hiddenSources } = useSourceVisibility();
  const visibility = useSetSourceHidden();
  return (
    <div className="a-list" role="region" aria-label="Zdroje">
      {SOURCE_KEYS.map((key) => {
        const hidden = hiddenSources.includes(key);
        return (
          <SettingRow key={key} title={SOURCE_LABEL[key]}>
            <Button
              aria-label={`${hidden ? 'Zobraziť' : 'Skryť'} ${SOURCE_LABEL[key]}`}
              disabled={visibility.isPending}
              onClick={() => {
                visibility.mutate(
                  { source: key, hidden: !hidden },
                  {
                    onError: (error) => {
                      showToast(describeError(error));
                    },
                  },
                );
              }}
            >
              {hidden ? 'Zobraziť' : 'Skryť'}
            </Button>
            {hidden || connections[key] === 'unavailable' ? null : (
              <Button
                aria-label={`${connections[key] === 'missing' ? 'Pripojiť' : 'Nastaviť'} ${SOURCE_LABEL[key]}`}
                onClick={() => {
                  openSourceSetup(key);
                }}
              >
                {connections[key] === 'missing' ? 'Pripojiť' : 'Nastaviť'}
              </Button>
            )}
          </SettingRow>
        );
      })}
    </div>
  );
}
