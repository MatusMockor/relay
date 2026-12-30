import { FolderIcon, Icon, TooltipButton } from '@relay/ui';
import { NEXT } from '../../state/folders';
import { setUi } from '../../state/ui-store';
import { selectFolder } from '../mail/navigation';
import { useNextCount } from '../next/use-next';
import { NEXT_LABEL } from '../sources/use-source-title';
import { AgentSources } from './AgentSources';
import { CountBadge } from './CountBadge';
import { FolderEditHost } from './edit/FolderEditHost';
import { MailSource } from './MailSource';
import { MessageSources } from './MessageSources';
import { SidebarFooter } from './SidebarFooter';
import { SidebarRow } from './SidebarRow';
import { TaskSystemFolders } from './TaskSystemFolders';
import { useFolderOn } from './use-folder-on';
import { useSourceMenu } from './use-source-menu';
import { useSourceStates } from './use-source-states';

function SidebarHeader() {
  return (
    <div className="fold-bar">
      <b>Relay</b>
      <TooltipButton
        className="hide"
        tip="Skryť panel"
        shortcut={['[']}
        aria-label="Skryť panel"
        onClick={() => {
          setUi({ leftUser: false });
        }}
      >
        <FolderIcon name="side" />
      </TooltipButton>
    </div>
  );
}

function NextRow() {
  return (
    <SidebarRow
      icon={<Icon name="layers" size={18} strokeWidth={1.4} />}
      label={NEXT_LABEL}
      title={`${NEXT_LABEL} - zmienky, priame správy a agenti, ktorí na teba čakajú`}
      on={useFolderOn(NEXT)}
      tail={<CountBadge count={useNextCount()} />}
      onOpen={() => {
        selectFolder(NEXT);
      }}
    />
  );
}

export function FolderSidebar({ width }: { readonly width: number }) {
  const states = useSourceStates();
  const menu = useSourceMenu();
  return (
    <nav className="fold" id="fold" aria-label="Priečinky" style={{ width }}>
      <SidebarHeader />
      <div className="fold-list">
        <NextRow />
        <MessageSources states={states} menu={menu} />
        <AgentSources states={states} menu={menu} />
        <TaskSystemFolders />
      </div>
      <MailSource state={states.mail} menu={menu} />
      <SidebarFooter />
      <FolderEditHost />
    </nav>
  );
}
