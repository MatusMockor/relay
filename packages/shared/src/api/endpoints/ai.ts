import { z } from 'zod';
import {
  AiJobInputSchema,
  AiJobSchema,
  AiRunnerInfoSchema,
  AiRunnerKindSchema,
} from '../../domain/ai';
import { AiEffortSchema, AiModelIdSchema } from '../../domain/ai-model-catalog';
import { AiModelCatalogSchema } from '../../domain/ai-runner-models';
import { AiJobIdSchema } from '../../domain/ids';
import { idParamsOf } from '../common';
import { defineEndpoint } from '../endpoint';
import { aiWorkerEndpoints } from './ai-worker';

export * from './ai-worker';

export const CreateAiJobBodySchema = z
  .object({
    input: AiJobInputSchema,
    runner: AiRunnerKindSchema.optional(),
    model: AiModelIdSchema.nullable().optional(),
    effort: AiEffortSchema.nullable().optional(),
  })
  .superRefine((body, context) => {
    const choosesModel = (body.model ?? null) !== null || (body.effort ?? null) !== null;
    if (!choosesModel || body.runner !== undefined) {
      return;
    }
    context.addIssue({
      code: 'custom',
      message: 'A model or effort needs a runner',
      path: ['model'],
    });
  });
export type CreateAiJobBody = z.infer<typeof CreateAiJobBodySchema>;

export const aiEndpoints = {
  createJob: defineEndpoint({
    method: 'POST',
    path: '/ai/jobs',
    auth: 'user',
    body: CreateAiJobBodySchema,
    response: AiJobSchema,
  }),
  getJob: defineEndpoint({
    method: 'GET',
    path: '/ai/jobs/:id',
    auth: 'user',
    params: idParamsOf(AiJobIdSchema),
    response: AiJobSchema,
  }),
  runners: defineEndpoint({
    method: 'GET',
    path: '/ai/runners',
    auth: 'user',
    response: z.array(AiRunnerInfoSchema),
  }),
  models: defineEndpoint({
    method: 'GET',
    path: '/ai/models',
    auth: 'user',
    response: AiModelCatalogSchema,
  }),
  refreshModels: defineEndpoint({
    method: 'POST',
    path: '/ai/models/refresh',
    auth: 'user',
    response: AiModelCatalogSchema,
  }),
  ...aiWorkerEndpoints,
};
