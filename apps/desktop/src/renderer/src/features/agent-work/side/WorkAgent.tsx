import type { AgentWorkAgent, AgentWorkRef } from '@relay/shared';
import { Avatar, Button, Icon, Status } from '@relay/ui';
import { useState } from 'react';
import { showToast } from '../../../state/toast-store';
import type { StatusMeta } from '../../agents/source-meta';
import { openNewWork } from '../../new-work/open-new-work';
import { ActButton } from '../ActButton';
import { meaningOf } from '../press/meaning';
import { useAgentWorkClient } from '../use-agent-work-client';
import { actFailureText } from '../write/act-failure';

const AGENT_STATE: Readonly<Record<AgentWorkAgent['state'], StatusMeta>> = {
  ready: { tone: 'ok', label: 'Pripravený' },
  paused: { tone: 'off', label: 'Pozastavený' },
  unavailable: { tone: 'bad', label: 'Nedostupný' },
};

export const PAUSED_TEXT = 'Kým je agent pozastavený, na správu nezareaguje.';

export interface WorkAgentProps {
  readonly work: AgentWorkRef;
  readonly sourceKey: string;
  readonly agent: AgentWorkAgent;
  readonly blocked: boolean;
}

export function WorkAgent({ work, sourceKey, agent, blocked }: WorkAgentProps) {
  const client = useAgentWorkClient();
  const [sending, setSending] = useState(false);
  const [askedFor, setAskedFor] = useState<AgentWorkAgent | null>(null);
  const { tone, label } = AGENT_STATE[agent.state];
  const paused = agent.state === 'paused';
  const asked = sending || askedFor === agent;
  const resume = () => {
    if (client === null) {
      return;
    }
    setSending(true);
    setAskedFor(agent);
    client
      .resumeAgent({ ref: work, sourceKey, agentId: agent.id })
      .catch((error: unknown) => {
        setAskedFor(null);
        showToast(actFailureText('Agenta sa nepodarilo spustiť', error));
      })
      .finally(() => {
        setSending(false);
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
          <ActButton
            meaning={meaningOf('resume', sourceKey, work, agent.id)}
            disabled={asked || blocked}
            onClick={resume}
          >
            {asked ? 'Spúšťam…' : 'Spustiť'}
          </ActButton>
        ) : null}
      </div>
      {paused ? <p>{PAUSED_TEXT}</p> : null}
      {work.source === 'paperclip' && agent.state !== 'unavailable' ? (
        <Button
          className="ag-open"
          onClick={() => {
            openNewWork({ source: 'paperclip', companyId: work.companyId, agentId: agent.id });
          }}
        >
          <Icon name="plus" size={14} />
          Ďalšia úloha pre tohto agenta
        </Button>
      ) : null}
    </>
  );
}
