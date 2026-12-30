import { SOURCE_KEYS } from '@relay/shared';
import { Button, Icon } from '@relay/ui';
import { useSourceVisibility } from '../../data/hooks/use-source-visibility';
import { SOURCES } from '../../state/folders';
import { useSourceReports } from '../connect/source-reports';
import { selectFolder } from '../mail/navigation';
import { SOURCE_LABEL } from '../sources/source-names';
import type { NextFilter } from './next-item';
import type { NextList } from './use-next-list';

const useWatched = ({ messages, agents, mail }: NextList): readonly string[] => {
  const reports = useSourceReports();
  const { hiddenSources } = useSourceVisibility();
  const answering = {
    slack: messages.status === 'ready',
    discord: true,
    t3: agents.status === 'ready',
    hermes: agents.status === 'ready',
    paperclip: agents.status === 'ready',
    mail: mail.status === 'ready',
  };
  const silent = agents.overview
    .filter(({ status }) => status !== 'ok')
    .map(({ source }) => source);
  return SOURCE_KEYS.filter(
    (key) =>
      key !== 'discord' &&
      !hiddenSources.includes(key) &&
      reports[key] === 'connected' &&
      answering[key] &&
      !silent.some((source) => source === key),
  ).map((key) => SOURCE_LABEL[key]);
};

const textOf = (watched: readonly string[], filter: NextFilter): string => {
  if (watched.length === 0) {
    return 'Teraz tu nie je zdroj, ktorý by Relay mohol sledovať.';
  }
  const sources = `Relay sleduje: ${watched.join(', ')}.`;
  return filter === 'all' ? sources : `Žiadna správa ani agent nečaká. ${sources}`;
};

export function NextEmpty({ list }: { readonly list: NextList }) {
  const watched = useWatched(list);
  return (
    <div className="zero small">
      <div className="zero-in">
        <span className="zero-ic" aria-hidden="true">
          <Icon name="layers" size={18} />
        </span>
        <h2>Nič na teba nečaká</h2>
        <p>{textOf(watched, list.filter)}</p>
        <div className="go">
          <Button
            onClick={() => {
              selectFolder(SOURCES);
            }}
          >
            Spravovať zdroje
          </Button>
        </div>
      </div>
    </div>
  );
}
