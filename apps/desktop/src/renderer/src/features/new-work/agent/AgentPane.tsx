import { type AgentWorkSourceKind, MAX_AGENT_WORK_TEXT } from '@relay/shared';
import { type RefObject, useRef } from 'react';
import type { AgentWorkClient } from '../../agent-work/agent-work-client';
import { useKeptFocus } from '../../launcher/use-kept-focus';
import { missingFiles } from '../files/sent-files';
import { WorkFiles } from '../files/WorkFiles';
import { closeNewWork } from '../open-new-work';
import { AvailabilityNote } from '../source/AvailabilityNote';
import { ConnectAction } from '../source/ConnectAction';
import type { WorkSources } from '../source/use-work-sources';
import { isReadyToSend, useNewWorkStore } from '../state/new-work-store';
import { UncertainNotice } from '../UncertainNotice';
import { useStartShortcut } from '../use-start-shortcut';
import { WorkFooter } from '../WorkFooter';
import { WorkText } from '../WorkText';
import { StartAction, UncertainActions } from './AgentActions';
import { AgentTargetFields } from './AgentTargetFields';
import { useAgentStart } from './use-agent-start';
import { useAgentTarget } from './use-agent-target';
import { PAUSED_NOTE, WORK_COPY } from './work-copy';

export interface AgentPaneProps {
  readonly source: AgentWorkSourceKind;
  readonly client: AgentWorkClient;
  readonly sources: WorkSources;
  readonly shortcut: RefObject<(() => void) | null>;
}

export function AgentPane({ source, client, sources, shortcut }: AgentPaneProps) {
  const content = useRef<HTMLDivElement>(null);
  useKeptFocus(content);
  const state = useNewWorkStore();
  const { phase } = state;
  const availability = sources.availability[source];
  const choice = useAgentTarget(source, sources.targets);
  const actions = useAgentStart(client, sources.retry);
  const copy = WORK_COPY[source];
  const reachable = availability.kind === 'ready' || availability.kind === 'loading';
  const sending = phase.kind === 'sending';
  const uncertain = phase.kind === 'uncertain' ? phase : null;
  const lostFiles = missingFiles(state).map(({ name }) => name);
  const target = availability.kind === 'ready' ? choice.target : null;
  const startable = target !== null && isReadyToSend(state, MAX_AGENT_WORK_TEXT);
  const start = () => {
    if (startable) {
      actions.start(target);
    }
  };
  useStartShortcut(shortcut, start);
  const paused = source === 'paperclip' && choice.agent?.paused === true;
  return (
    <div ref={content} className="lch-form">
      {reachable ? (
        <AgentTargetFields
          source={source}
          choice={choice}
          loading={availability.kind === 'loading'}
          disabled={sending || uncertain !== null}
        />
      ) : null}
      <WorkText placeholder={copy.placeholder} maxLength={MAX_AGENT_WORK_TEXT}>
        <WorkFiles />
      </WorkText>
      {phase.kind === 'failed' ? (
        <p className="nw-bad" role="alert">{`${copy.failed} ${phase.message}`}</p>
      ) : null}
      {uncertain === null ? null : (
        <UncertainNotice
          phase={uncertain}
          doubt={copy.uncertain}
          nothingFound={copy.nothingFound}
          lostFiles={lostFiles}
          onOpen={actions.open}
        />
      )}
      <AvailabilityNote source={source} availability={availability} />
      {uncertain === null && reachable ? (
        <p className="lch-note">{paused ? PAUSED_NOTE : copy.note}</p>
      ) : null}
      <WorkFooter cancelLabel={uncertain === null ? 'Zrušiť' : 'Zavrieť'} onCancel={closeNewWork}>
        {uncertain === null ? null : (
          <UncertainActions
            phase={uncertain}
            lostFiles={lostFiles.length > 0}
            reachable={reachable || availability.kind === 'offline'}
            onCheck={actions.check}
            onResend={actions.resend}
          />
        )}
        {reachable || (uncertain !== null && availability.kind === 'offline') ? null : (
          <ConnectAction
            source={source}
            availability={availability}
            checking={sources.checking}
            onRetry={sources.retry}
          />
        )}
        {uncertain === null && reachable ? (
          <StartAction label={copy.start} sending={sending} disabled={!startable} onStart={start} />
        ) : null}
      </WorkFooter>
    </div>
  );
}
