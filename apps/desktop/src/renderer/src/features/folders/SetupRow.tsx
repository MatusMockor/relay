import type { SourceKey } from '@relay/shared';
import { SOURCES } from '../../state/folders';
import { openSourceSetup } from '../connect/source-connection';
import { SourceLogo } from '../connect/SourceLogo';
import { selectFolder } from '../mail/navigation';
import { SOURCE_LABEL } from '../sources/source-names';
import { SidebarRow } from './SidebarRow';
import type { SourceState } from './use-source-states';
import type { SourceMenu } from './use-source-menu';

interface SetupRowProps {
  readonly source: SourceKey;
  readonly state: Exclude<SourceState, 'hidden' | 'connected'>;
  readonly menu: SourceMenu;
}

const unavailableOf = (source: SourceKey): { readonly note: string; readonly title: string } =>
  source === 'slack'
    ? { note: 'Len lokálne', title: 'Slack funguje len v lokálnom režime.' }
    : {
        note: 'Len v aplikácii',
        title: `${SOURCE_LABEL[source]} funguje len v aplikácii Relay pre počítač.`,
      };

export function SetupRow({ source, state, menu }: SetupRowProps) {
  const label = SOURCE_LABEL[source];
  const icon = <SourceLogo source={source} />;
  const openSources = () => {
    selectFolder(SOURCES);
  };
  if (state === 'missing') {
    return (
      <SidebarRow
        icon={icon}
        label={label}
        title={`Pripojiť ${label}`}
        tail={<span className="src-link">Pripojiť</span>}
        onOpen={() => {
          openSourceSetup(source);
        }}
        onMenu={menu(source)}
      />
    );
  }
  if (state === 'pending') {
    return <SidebarRow icon={icon} label={label} onOpen={openSources} onMenu={menu(source)} />;
  }
  const { note, title } = unavailableOf(source);
  return (
    <SidebarRow
      icon={icon}
      label={label}
      title={title}
      tail={
        <span className="src-note-s">
          <span aria-hidden="true">{note}</span>
          <span className="sr-only">{title}</span>
        </span>
      }
      onOpen={openSources}
      onMenu={menu(source)}
    />
  );
}
