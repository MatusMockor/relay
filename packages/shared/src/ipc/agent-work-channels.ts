import { z } from 'zod';
import { OkResponseSchema } from '../api/common';
import {
  AgentWorkDocumentSchema,
  AgentWorkEventSchema,
  AgentWorkPageSchema,
} from '../domain/agent-work';
import { AgentWorkRefSchema } from '../domain/agent-work-ref';
import {
  AgentWorkDecisionInputSchema,
  AgentWorkReplyInputSchema,
  AgentWorkResumeInputSchema,
  AgentWorkStartInputSchema,
  AgentWorkStopInputSchema,
  AgentWorkTargetsSchema,
  agentWorkWriteSchema,
} from '../domain/agent-work-writes';
import { invokeChannel, streamChannel } from './define';

const IdSchema = z.string().min(1).max(512);
const RefInputSchema = z.object({ ref: AgentWorkRefSchema });

export const agentWorkInvokeChannels = {
  'local.agentWork.earlier': invokeChannel(
    RefInputSchema.extend({ before: IdSchema }),
    AgentWorkPageSchema,
  ),
  'local.agentWork.document': invokeChannel(
    RefInputSchema.extend({ key: IdSchema }),
    AgentWorkDocumentSchema,
  ),
  'local.agentWork.openFile': invokeChannel(
    RefInputSchema.extend({ fileId: IdSchema }),
    OkResponseSchema,
  ),
  'local.agentWork.reply': invokeChannel(AgentWorkReplyInputSchema, agentWorkWriteSchema(z.null())),
  'local.agentWork.decide': invokeChannel(
    AgentWorkDecisionInputSchema,
    agentWorkWriteSchema(z.null()),
  ),
  'local.agentWork.stop': invokeChannel(AgentWorkStopInputSchema, OkResponseSchema),
  'local.agentWork.resumeAgent': invokeChannel(AgentWorkResumeInputSchema, OkResponseSchema),
  'local.agentWork.targets': invokeChannel(z.undefined(), AgentWorkTargetsSchema),
  'local.agentWork.start': invokeChannel(
    AgentWorkStartInputSchema,
    agentWorkWriteSchema(AgentWorkRefSchema),
  ),
  'local.agentWork.resolveLink': invokeChannel(
    RefInputSchema.extend({ path: z.string().min(1).max(2_048) }),
    AgentWorkRefSchema.nullable(),
  ),
};

export const agentWorkStreamChannels = {
  'local.agentWork.watch': streamChannel(AgentWorkRefSchema, AgentWorkEventSchema),
};
