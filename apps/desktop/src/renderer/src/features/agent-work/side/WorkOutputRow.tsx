import { describeError } from '@relay/client';
import type { AgentWorkFile, AgentWorkOutput, AgentWorkRef } from '@relay/shared';
import { useState } from 'react';
import { useAppContext } from '../../../data/hooks/services-context';
import { showToast } from '../../../state/toast-store';
import { setUi } from '../../../state/ui-store';
import { dayAndTime } from '../../agents/run-time';
import { fileBadge } from '../../messenger/files/chat-file-kind';
import { jumpToEntry } from '../feed/feed-jump';
import { useAgentWorkClient } from '../use-agent-work-client';
import type { WorkFileOutput } from './work-blocks';

interface RowTextProps {
  readonly name: string;
  readonly kind: string;
  readonly at: string | null;
}

function RowText({ name, kind, at }: RowTextProps) {
  const now = useAppContext().now?.() ?? new Date();
  return (
    <span className="aw-out">
      <span className="aw-more-t">{name}</span>
      <span className="aw-out-m">{at === null ? kind : `${kind} · ${dayAndTime(at, now)}`}</span>
    </span>
  );
}

const useFileOpening = (work: AgentWorkRef, { id, name }: AgentWorkFile) => {
  const client = useAgentWorkClient();
  const [busy, setBusy] = useState(false);
  const open = () => {
    if (client === null) {
      return;
    }
    setBusy(true);
    client
      .openFile(work, id)
      .catch((error: unknown) => {
        showToast(`Súbor ${name} sa nepodarilo otvoriť: ${describeError(error)}`);
      })
      .finally(() => {
        setBusy(false);
      });
  };
  return { busy, open };
};

interface FileRowProps {
  readonly work: AgentWorkRef;
  readonly output: WorkFileOutput;
  readonly reachable: ReadonlySet<string>;
  readonly onMoved?: (() => void) | undefined;
}

const NAME_ONLY = 'Služba poskytla iba názov súboru';

function FileRow({ work, output, reachable, onMoved }: FileRowProps) {
  const { file, entryId, at } = output;
  const { busy, open } = useFileOpening(work, file);
  const text = (
    <RowText name={file.name} kind={busy ? 'Otváram…' : fileBadge(file)} at={busy ? null : at} />
  );
  if (file.canOpen) {
    return (
      <button type="button" title={file.name} disabled={busy} onClick={open}>
        {text}
      </button>
    );
  }
  const title = `${file.name} - ${NAME_ONLY}`;
  return entryId !== null && reachable.has(entryId) ? (
    <button
      type="button"
      title={title}
      onClick={() => {
        onMoved?.();
        jumpToEntry(work, entryId);
      }}
    >
      {text}
    </button>
  ) : (
    <span className="aw-out-x" title={title}>
      {text}
    </span>
  );
}

export interface WorkOutputRowProps {
  readonly work: AgentWorkRef;
  readonly output: AgentWorkOutput;
  readonly reachable: ReadonlySet<string>;
  readonly onMoved?: (() => void) | undefined;
}

export function WorkOutputRow({ work, output, reachable, onMoved }: WorkOutputRowProps) {
  if (output.kind === 'file') {
    return <FileRow work={work} output={output} reachable={reachable} onMoved={onMoved} />;
  }
  return (
    <button
      type="button"
      title={output.title}
      onClick={() => {
        onMoved?.();
        setUi({ workDocument: output.key, rightNarrow: null });
      }}
    >
      <RowText name={output.title} kind="Dokument" at={output.at} />
    </button>
  );
}
