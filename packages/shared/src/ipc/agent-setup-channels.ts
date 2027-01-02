import { z } from 'zod';
import { AgentOverviewEventSchema, AgentRunOpenRequestSchema } from '../domain/agent-overview';
import {
  AgentConfigChangeSchema,
  AgentOverviewSetupSchema,
  AgentSignInInputSchema,
  SignInAgentSourceSchema,
} from '../domain/agent-overview-config';
import { invokeChannel, streamChannel } from './define';

export const agentSetupInvokeChannels = {
  'local.agents.setup': invokeChannel(z.undefined(), AgentOverviewSetupSchema),
  'local.agents.configure': invokeChannel(AgentConfigChangeSchema, AgentOverviewSetupSchema),
  'local.agents.signIn': invokeChannel(AgentSignInInputSchema, AgentOverviewSetupSchema),
  'local.agents.signOut': invokeChannel(
    z.object({ source: SignInAgentSourceSchema }),
    AgentOverviewSetupSchema,
  ),
};

export const agentSetupStreamChannels = {
  'local.agents.view': streamChannel(z.undefined(), AgentOverviewEventSchema),
  'local.agents.openRequested': streamChannel(z.undefined(), AgentRunOpenRequestSchema),
};
