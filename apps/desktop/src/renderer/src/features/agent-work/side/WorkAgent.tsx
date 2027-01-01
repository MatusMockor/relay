import { describeError } from '@relay/client';
import type { AgentWorkAgent, AgentWorkRef } from '@relay/shared';
import { Avatar, Status } from '@relay/ui';
import { useState } from 'react';
import { showToast } from '../../../state/toast-store';
import type { StatusMeta } from '../../agents/source-meta';
import { ActButton } from '../ActButton';
import { useAgentWorkClient } from '../use-agent-work-client';

const AGENT_STATE: Readonly<Record<AgentWorkAgent['state'], StatusMeta>> = {
  ready: { tone: 'ok', label: 'Pripravený' },
  paused: { tone: 'off', label: 'Pozastavený' },
  unavailable: { tone: 'bad', label: 'Nedostupný' },
};

export const PAUSED_TEXT = 'Kým je agent pozastavený, na správu nezareaguje.';

export interface WorkAgentProps {
  readonly work: AgentWorkRef;
  readonly agent: AgentWorkAgent;
  readonly blocked: boolean;
}

export function WorkAgent({ work, agent, blocked }: WorkAgentProps) {
  const client = useAgentWorkClient();
  const [asked, setAsked] = useState(false);
  const { tone, label } = AGENT_STATE[agent.state];
  const paused = agent.state === 'paused';
  const resume = () => {
    if (client === null) {
      return;
    }
    setAsked(true);
    client.resumeAgent(work).catch((error: unknown) => {
      setAsked(false);
      showToast(`Agenta sa nepodarilo spustiť: ${describeError(error)}`);
    });
  };
  return (
    <>
      <div className="aw-agent">
        <Avatar name={agent.name} size="sm" />
        <span className="aw-agent-n" title={agent.name}>
          {agent.name}
        </span>
        <Status tone={tone} label={label} />
        <span className="sp" />
        {paused && agent.canResume ? (
          <ActButton disabled={asked || blocked} onClick={resume}>
            {asked ? 'Spúšťam…' : 'Spustiť'}
          </ActButton>
        ) : null}
      </div>
      {paused ? <p>{PAUSED_TEXT}</p> : null}
    </>
  );
}
