import { Icon, IconButton, Spark, TooltipButton } from '@relay/ui';
import { MOD } from '../../lib/platform-keys';
import { openKeyOf } from '../../state/open-item';
import { setUi, useUiStore } from '../../state/ui-store';
import { openRight, toggleRight } from '../mail/navigation';
import { rightPlaceOf } from '../side/right-panel-state';
import { HistoryNav } from './HistoryNav';
import { MeAvatar } from './MeAvatar';
import { SearchField } from './SearchField';
import { ViewHeading } from './ViewHeading';

export interface TopBarProps {
  readonly leftVisible: boolean;
  readonly rightVisible: boolean;
  readonly starting?: boolean;
}

export function TopBar({ leftVisible, rightVisible, starting = false }: TopBarProps) {
  const inThread = useUiStore((state) => openKeyOf(state) !== null);
  const searchOpen = useUiStore((state) => state.searchOpen);
  const atSources = useUiStore((state) => rightPlaceOf(state) === 'sources');
  return (
    <div className="a-top">
      {leftVisible ? null : (
        <IconButton
          className="lt-btn"
          label="Zobraziť ľavý panel"
          shortcut={['[']}
          onClick={() => {
            setUi({ leftUser: true });
          }}
        >
          <Icon name="panelLeft" />
        </IconButton>
      )}
      <HistoryNav />
      <ViewHeading starting={starting} />
      <div className="right">
        <SearchField open={searchOpen && !inThread} />
        <IconButton
          className="ai"
          label="Spýtať sa AI"
          shortcut={['A']}
          onClick={() => {
            openRight('ai');
          }}
        >
          <Spark />
        </IconButton>
        {atSources && !rightVisible ? null : (
          <IconButton
            label={rightVisible ? 'Skryť pravý panel' : 'Zobraziť pravý panel'}
            shortcut={['I']}
            active={rightVisible}
            onClick={toggleRight}
          >
            <Icon name="panelRight" />
          </IconButton>
        )}
        <TooltipButton
          className="me-btn"
          tip="Nastavenia"
          shortcut={[`${MOD},`]}
          aria-label="Nastavenia"
          onClick={() => {
            setUi({ overlay: { kind: 'settings', section: 'accounts', adding: false } });
          }}
        >
          <MeAvatar size="sm" />
        </TooltipButton>
      </div>
    </div>
  );
}
