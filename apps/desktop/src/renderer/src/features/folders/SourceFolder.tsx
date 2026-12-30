import { Icon, type StrokeIconName } from '@relay/ui';
import { type Folder, folderKey } from '../../state/folders';
import { useUiStore } from '../../state/ui-store';
import { selectFolder } from '../mail/navigation';

interface SourceFolderProps {
  readonly folder: Folder;
  readonly icon: StrokeIconName;
  readonly label: string;
  readonly title?: string;
  readonly count?: number;
  readonly unread?: boolean;
  readonly warning?: string | null;
  readonly onOpen?: () => void;
}

export function SourceFolder({
  folder,
  icon,
  label,
  title,
  count = 0,
  unread = false,
  warning = null,
  onOpen = () => {
    selectFolder(folder);
  },
}: SourceFolderProps) {
  const on = useUiStore((state) => folderKey(state.folder) === folderKey(folder));
  return (
    <button
      type="button"
      className={`f src-f${on ? ' on' : ''}${unread ? ' unread' : ''}`}
      title={warning ?? title ?? label}
      aria-current={on ? 'page' : undefined}
      onClick={onOpen}
    >
      <Icon name={icon} />
      <span className="fl">{label}</span>
      {warning === null ? null : (
        <span className="src-warn" role="img" aria-label="Chyba pripojenia">
          <Icon name="warning" size={12} />
        </span>
      )}
      {warning === null && count > 0 ? <span className="n">{count}</span> : null}
    </button>
  );
}
