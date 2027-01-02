import { Icon, IconButton, Sheet } from '@relay/ui';
import { useEffect, useRef, useState } from 'react';
import { watchPresses } from '../agent-work/press/press-clock';
import { useAgentWorkClient } from '../agent-work/use-agent-work-client';
import { LaunchStarted } from '../launcher/launch/LaunchStarted';
import { handleStartShortcut } from '../launcher/start-shortcut';
import { NewWorkPanes } from './NewWorkPanes';
import { closeNewWork, NEW_WORK_TITLE, type NewWorkRequest } from './open-new-work';
import type { StartedThread } from './thread/start-thread';
import { WorkFooter } from './WorkFooter';

const isHeldOnButton = (event: KeyboardEvent): boolean =>
  event.repeat && event.key === 'Enter' && event.target instanceof HTMLButtonElement;

export interface NewWorkDialogProps {
  readonly request: NewWorkRequest;
}

export function NewWorkDialog({ request }: NewWorkDialogProps) {
  const client = useAgentWorkClient();
  const shortcut = useRef<(() => void) | null>(null);
  const [started, setStarted] = useState<StartedThread | null>(null);
  useEffect(watchPresses, []);
  const onKey = (event: KeyboardEvent): boolean => {
    if (isHeldOnButton(event)) {
      event.preventDefault();
      return true;
    }
    return handleStartShortcut(event, shortcut.current);
  };
  return (
    <Sheet label={NEW_WORK_TITLE} className="lch new-work" onClose={closeNewWork} onKey={onKey}>
      <header className="lch-head">
        <Icon name="robot" size={16} />
        <h3>{NEW_WORK_TITLE}</h3>
        <IconButton label="Zavrieť" shortcut={['Esc']} onClick={closeNewWork}>
          <Icon name="x" />
        </IconButton>
      </header>
      {client === null ? (
        <>
          <p className="lch-lead">
            Prácu agentom zadáš v desktopovej aplikácii Relay, ktorá beží priamo na tvojom počítači.
          </p>
          <WorkFooter cancelLabel="Zavrieť" onCancel={closeNewWork} />
        </>
      ) : null}
      {client !== null && started === null ? (
        <NewWorkPanes
          client={client}
          request={request}
          shortcut={shortcut}
          onStarted={setStarted}
        />
      ) : null}
      {started === null ? null : <LaunchStarted {...started} onClose={closeNewWork} />}
    </Sheet>
  );
}
