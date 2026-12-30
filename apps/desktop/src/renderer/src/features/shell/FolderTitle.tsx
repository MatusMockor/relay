import { NEUTRAL } from '@relay/client';
import { useLabels } from '@relay/client/react';
import { FolderIcon, Icon } from '@relay/ui';
import { folderIconOf } from '../folders/folder-icons';
import { useFolderMailbox } from '../folders/use-folder-mailbox';
import { useLabelColor } from '../labels/use-label-color';
import { VIEW_META, viewOf } from '../../state/folders';
import { useUiStore } from '../../state/ui-store';
import { useMailActions } from '../mail/MailActionsProvider';
import { ConversationTopTitle } from '../messenger/header/ConversationTopTitle';
import { useSourceTitle } from '../sources/use-source-title';
import { TaskSystemTitle } from '../task-systems/TaskSystemTitle';

export function FolderTitle() {
  const folder = useUiStore((state) => state.folder);
  const { items } = useMailActions();
  const labels = useLabels();
  const colorOf = useLabelColor();
  const mailbox = useFolderMailbox(folder);
  const source = useSourceTitle(folder);
  const count = items.length;
  if (folder.kind === 'taskSystem') {
    return <TaskSystemTitle connectionId={folder.connectionId} />;
  }
  if (folder.kind === 'chatConversation') {
    return (
      <div className="a-title">
        <h2>
          <ConversationTopTitle conversationId={folder.conversationId} />
        </h2>
      </div>
    );
  }
  if (source !== null) {
    return (
      <div className="a-title">
        <h2>
          <Icon name={source.icon} size={15} />
          <span className="a-tt" title={source.label}>
            {source.label}
          </span>
        </h2>
      </div>
    );
  }
  if (folder.kind === 'label') {
    const label = labels.data?.find((item) => item.id === folder.labelId);
    return (
      <div className="a-title">
        <h2>
          <span
            className="lbl-dot"
            style={{ ['--d' as string]: label === undefined ? NEUTRAL : colorOf(label) }}
          />
          <span className="a-tt" title={label?.name ?? 'Štítok'}>
            {label?.name ?? 'Štítok'}
          </span>
          {count > 0 ? <b>{count}</b> : null}
        </h2>
      </div>
    );
  }
  if (folder.kind === 'mailbox') {
    const name = mailbox?.name ?? 'Priečinok';
    return (
      <div className="a-title">
        <h2>
          <FolderIcon name="folder" />
          <span className="a-tt" title={mailbox?.path ?? name}>
            {name}
          </span>
          {count > 0 ? <b>{count}</b> : null}
        </h2>
      </div>
    );
  }
  const view = viewOf(folder);
  const meta = VIEW_META[view];
  return (
    <div className="a-title">
      <h2>
        <FolderIcon name={folderIconOf(view)} />
        <span className="a-tt" title={meta.label}>
          {meta.label}
        </span>
        {count > 0 ? <b>{count}</b> : null}
      </h2>
    </div>
  );
}
