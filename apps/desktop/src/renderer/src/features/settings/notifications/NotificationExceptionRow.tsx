import type { NotificationException, NotificationExceptionMode } from '@relay/shared';
import { FolderIcon, Icon, IconButton, Segmented } from '@relay/ui';
import { EXCEPTION_MODES, MODE_LABELS } from './exception-copy';
import type { ExceptionDisplay } from './exception-display';

export interface NotificationExceptionRowProps {
  readonly exception: NotificationException;
  readonly display: ExceptionDisplay;
  readonly disabled: boolean;
  readonly onMode: (mode: NotificationExceptionMode) => void;
  readonly onRemove: () => void;
}

function KindIcon({ kind }: { readonly kind: NotificationException['target']['kind'] }) {
  if (kind === 'folder') {
    return <FolderIcon name="label" />;
  }
  return <Icon name={kind === 'split' ? 'columns' : 'user'} />;
}

const MODE_OPTIONS = EXCEPTION_MODES.map((value) => ({ value, label: MODE_LABELS[value] }));

export function NotificationExceptionRow({
  exception,
  display,
  disabled,
  onMode,
  onRemove,
}: NotificationExceptionRowProps) {
  return (
    <li className="srow ntf-row" aria-label={`Výnimka ${display.name}`}>
      <div className="lbl-row-l">
        <KindIcon kind={exception.target.kind} />
        <div className="l">
          <b>{display.name}</b>
          <span>{display.subtitle}</span>
        </div>
      </div>
      <div className="r">
        <Segmented<NotificationExceptionMode>
          label={`Notifikácie pre ${display.name}`}
          value={exception.mode}
          options={MODE_OPTIONS}
          disabled={disabled}
          onChange={onMode}
        />
        <IconButton
          label={`Odstrániť výnimku ${display.name}`}
          disabled={disabled}
          onClick={onRemove}
        >
          <Icon name="trash" />
        </IconButton>
      </div>
    </li>
  );
}
