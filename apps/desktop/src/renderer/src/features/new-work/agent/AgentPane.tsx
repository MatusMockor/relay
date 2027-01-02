import { type AgentWorkSourceKind, MAX_AGENT_WORK_TEXT } from '@relay/shared';
import { Button } from '@relay/ui';
import { type RefObject, useRef } from 'react';
import type { AgentWorkClient } from '../../agent-work/agent-work-client';
import { SOURCE_NAME } from '../../agents/source-meta';
import { useKeptFocus } from '../../launcher/use-kept-focus';
import { missingFiles } from '../files/sent-files';
import { WorkFiles } from '../files/WorkFiles';
import { closeNewWork, type NewWorkRequest } from '../open-new-work';
import { AvailabilityNote } from '../source/AvailabilityNote';
import { ConnectAction } from '../source/ConnectAction';
import type { WorkSources } from '../source/use-work-sources';
import { isReadyToSend, UNCHECKED, useNewWorkStore } from '../state/new-work-store';
import { UncertainNotice } from '../UncertainNotice';
import { useStartShortcut } from '../use-start-shortcut';
import { WorkFooter } from '../WorkFooter';
import { WorkText } from '../WorkText';
import { StartAction, UncertainActions } from './AgentActions';
import { AgentTargetFields } from './AgentTargetFields';
import { whyNotRepeat } from './repeat-limit';
import { openOverview, useAgentStart } from './use-agent-start';
import { useAgentTarget } from './use-agent-target';
import { GONE, PAUSED_NOTE, REPLACED, WORK_COPY } from './work-copy';

export interface AgentPaneProps {
  readonly source: AgentWorkSourceKind;
  readonly client: AgentWorkClient;
  readonly sources: WorkSources;
  readonly asked: NewWorkRequest | null;
  readonly onChosen: () => void;
  readonly shortcut: RefObject<(() => void) | null>;
}

export function AgentPane({ source, client, sources, asked, shortcut, onChosen }: AgentPaneProps) {
  const content = useRef<HTMLDivElement>(null);
  useKeptFocus(content);
  const state = useNewWorkStore();
  const { phase } = state;
  const availability = sources.availability[source];
  const choice = useAgentTarget(source, sources.targets[source].data, asked);
  const reread = () => {
    sources.retry(source);
  };
  const actions = useAgentStart(client, reread);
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
  const { replaced, gone } = choice;
  const asking = uncertain === null && !sending && (replaced || gone);
  const closed = uncertain === null ? null : whyNotRepeat(state.attempt, replaced, lostFiles);
  const paused = source === 'paperclip' && choice.agent?.paused === true;
  return (
    <div ref={content} className="lch-form">
      {reachable && (uncertain === null || !replaced) ? (
        <AgentTargetFields
          source={source}
          choice={choice}
          loading={availability.kind === 'loading'}
          disabled={sending || uncertain !== null}
          onChosen={onChosen}
        />
      ) : null}
      {asking ? (
        <p className="nw-bad" role="status">
          {replaced ? REPLACED.choose(SOURCE_NAME[source]) : GONE[source]}
        </p>
      ) : null}
      {phase.kind === 'failed' ? (
        <p className="nw-bad" role="alert">{`${copy.failed} ${phase.message}`}</p>
      ) : null}
      <WorkText placeholder={copy.placeholder} maxLength={MAX_AGENT_WORK_TEXT}>
        <WorkFiles />
      </WorkText>
      {uncertain !== null && closed !== null ? (
        <UncertainNotice
          phase={{ ...uncertain, message: closed, check: UNCHECKED }}
          doubt={copy.uncertain}
          nothingFound={copy.nothingFound}
          checkable={false}
        />
      ) : null}
      {uncertain === null || closed !== null ? null : (
        <UncertainNotice
          phase={uncertain}
          doubt={copy.uncertain}
          nothingFound={copy.nothingFound}
          lostFiles={lostFiles}
          onOpen={actions.open}
        />
      )}
      <AvailabilityNote source={source} availability={availability} />
      {uncertain === null && reachable && !asking ? (
        <p className="lch-note">{paused ? PAUSED_NOTE : copy.note}</p>
      ) : null}
      <WorkFooter cancelLabel={uncertain === null ? 'Zrušiť' : 'Zavrieť'} onCancel={closeNewWork}>
        {closed !== null && !replaced ? (
          <Button
            variant="primary"
            onClick={() => {
              openOverview(source);
            }}
          >
            Pozrieť v prehľade
          </Button>
        ) : null}
        {uncertain === null || closed !== null ? null : (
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
            checking={sources.checking(source)}
            onRetry={reread}
          />
        )}
        {uncertain === null && reachable ? (
          <StartAction label={copy.start} sending={sending} disabled={!startable} onStart={start} />
        ) : null}
      </WorkFooter>
    </div>
  );
}
