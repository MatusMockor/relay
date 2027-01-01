import { useChatConnections } from '@relay/client/react';
import type { ChatConnectionId } from '@relay/shared';
import { useDiscordShortcut } from '../../data/hooks/use-discord-shortcuts';
import { useAppContext } from '../../data/hooks/services-context';
import { useUiStore } from '../../state/ui-store';
import { AgentWorkTitle } from '../agent-work/AgentWorkTitle';
import { useNow } from '../calendar/use-now';
import { WorkspaceTitle } from '../messenger/header/WorkspaceTitle';
import { NEXT_LABEL, SOURCES_LABEL } from '../sources/use-source-title';
import { dayTitle } from './day-title';
import { FolderTitle } from './FolderTitle';

const AGENTS_TITLE = 'Prehľad agentov';
const DISCORD_NOTE = 'Oficiálny web';

interface TitleTextProps {
  readonly label: string;
  readonly note?: string;
}

function TitleText({ label, note }: TitleTextProps) {
  return (
    <div className="a-title">
      <h2>
        <span className="a-tt" title={label}>
          {label}
        </span>
      </h2>
      {note === undefined ? null : <span className="a-note">{note}</span>}
    </div>
  );
}

function NextTitle() {
  const { now } = useAppContext();
  const current = useNow();
  return <TitleText label={NEXT_LABEL} note={dayTitle(now?.() ?? current)} />;
}

function DiscordTitle({ shortcutId }: { readonly shortcutId: string }) {
  const shortcut = useDiscordShortcut(shortcutId);
  return <TitleText label={shortcut?.label ?? 'Discord'} note={DISCORD_NOTE} />;
}

function SlackTitle({ connectionId }: { readonly connectionId: ChatConnectionId }) {
  const connection = useChatConnections().data?.find(({ id }) => id === connectionId);
  if (connection === undefined) {
    return <TitleText label="Slack" />;
  }
  return (
    <div className="a-title">
      <h2>
        <WorkspaceTitle connection={connection} />
      </h2>
    </div>
  );
}

export function ViewTitle() {
  const folder = useUiStore((state) => state.folder);
  if (folder.kind === 'chatWorkspace') {
    return <SlackTitle connectionId={folder.connectionId} />;
  }
  if (folder.kind === 'next') {
    return <NextTitle />;
  }
  if (folder.kind === 'agents') {
    return <TitleText label={AGENTS_TITLE} />;
  }
  if (folder.kind === 'agentRun') {
    return (
      <div className="a-title">
        <h2>
          <AgentWorkTitle work={folder.ref} />
        </h2>
      </div>
    );
  }
  if (folder.kind === 'sources') {
    return <TitleText label={SOURCES_LABEL} />;
  }
  if (folder.kind === 'discordHome') {
    return <TitleText label="Discord" note={DISCORD_NOTE} />;
  }
  return folder.kind === 'discord' ? (
    <DiscordTitle shortcutId={folder.shortcutId} />
  ) : (
    <FolderTitle />
  );
}
