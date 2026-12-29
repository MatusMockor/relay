import { z } from 'zod';
import { AgentOverviewEventSchema, AgentOverviewSchema } from '../domain/agent-overview';
import { invokeChannel, streamChannel } from './define';

export const agentOverviewInvokeChannels = {
  'local.agents.snapshot': invokeChannel(z.undefined(), AgentOverviewSchema),
  'local.agents.refresh': invokeChannel(z.undefined(), AgentOverviewSchema),
};

export const agentOverviewStreamChannels = {
  'local.agents.events': streamChannel(z.undefined(), AgentOverviewEventSchema),
};
