import { describeError } from '@relay/client';
import { type ChatFile, type ChatMessage, MAX_CHAT_FILE_BYTES } from '@relay/shared';
import { cx, Icon } from '@relay/ui';
import { useState } from 'react';
import { showToast } from '../../../state/toast-store';
import { formatSize } from '../../attachments/format-size';
import { ChatLink } from '../content/ChatLink';
import { useMessageActions } from '../message/message-actions';
import { fileBadge } from './chat-file-kind';

function FileLabel({ file, status }: { readonly file: ChatFile; readonly status: string }) {
  return (
    <>
      <span className="att-ty">{fileBadge(file)}</span>
      <span className="n">{file.name}</span>
      <span className="z">{status}</span>
    </>
  );
}

function DownloadChip({
  message,
  file,
}: {
  readonly message: ChatMessage;
  readonly file: ChatFile;
}) {
  const { downloadFile, openInProvider } = useMessageActions();
  const [busy, setBusy] = useState(false);
  const tooLarge = file.sizeBytes > MAX_CHAT_FILE_BYTES;
  const run = () => {
    if (tooLarge) {
      openInProvider(message);
      return;
    }
    setBusy(true);
    downloadFile(message, file)
      .catch((error: unknown) => {
        showToast(`Súbor ${file.name} sa nepodarilo stiahnuť: ${describeError(error)}`);
      })
      .finally(() => {
        setBusy(false);
      });
  };
  const size = formatSize(file.sizeBytes);
  return (
    <button
      type="button"
      className="att-open"
      aria-label={tooLarge ? `Otvoriť ${file.name} v Slacku` : `Stiahnuť ${file.name}`}
      disabled={busy}
      onClick={run}
    >
      <FileLabel file={file} status={busy ? 'Sťahujem…' : size} />
      <Icon name={tooLarge ? 'forward' : 'download'} size={14} />
    </button>
  );
}

export function FileChip({
  message,
  file,
}: {
  readonly message: ChatMessage;
  readonly file: ChatFile;
}) {
  return (
    <div className={cx('att', 'cm-file')}>
      {file.externalUrl === null ? (
        <DownloadChip message={message} file={file} />
      ) : (
        <ChatLink url={file.externalUrl}>
          <FileLabel file={file} status="Odkaz" />
        </ChatLink>
      )}
    </div>
  );
}
