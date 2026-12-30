import { z } from 'zod';

const FailureSchema = z.object({
  name: z.string(),
  code: z.union([z.string(), z.number()]).nullable(),
  status: z.number().nullable(),
});

const ServiceFailedSchema = z.object({
  event: z.literal('service-failed'),
  reason: z.enum(['already-running', 'configuration', 'crashed']),
  message: z.string().nullable(),
});
export type ServiceFailed = z.infer<typeof ServiceFailedSchema>;

export const ServiceReportSchema = z.discriminatedUnion('event', [
  z.object({ event: z.literal('gateway-ready') }),
  z.object({ event: z.literal('gateway-resumed') }),
  z.object({ event: z.literal('gateway-closed'), code: z.number() }),
  z.object({
    event: z.literal('gateway-retry'),
    delayMs: z.number(),
    failure: FailureSchema.nullable(),
  }),
  z.object({ event: z.literal('gateway-identify-wait'), until: z.iso.datetime() }),
  z.object({
    event: z.literal('gateway-fatal'),
    reason: z.enum(['invalid-token', 'invalid-intents', 'rejected']),
  }),
  z.object({
    event: z.literal('persistence-failed'),
    step: z.string(),
    failure: FailureSchema,
  }),
  z.object({ event: z.literal('t3-session'), state: z.string() }),
  z.object({ event: z.literal('launch-recorded') }),
  z.object({ event: z.literal('launch-failed'), reason: z.string() }),
  z.object({ event: z.literal('launch-crashed'), failure: FailureSchema }),
  z.object({ event: z.literal('interaction-failed'), failure: FailureSchema }),
  z.object({ event: z.literal('bridge-stopping'), reason: z.string() }),
  z.object({ event: z.literal('bridge-stopped') }),
  ServiceFailedSchema,
]);
export type ServiceReport = z.infer<typeof ServiceReportSchema>;

export const decodeServiceReport = (line: string): ServiceReport | null => {
  try {
    return ServiceReportSchema.safeParse(JSON.parse(line)).data ?? null;
  } catch {
    return null;
  }
};
