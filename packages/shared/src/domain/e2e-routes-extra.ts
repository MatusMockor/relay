import { z } from 'zod';

const RouteEndpointSchema = z.strictObject({
  host: z.string().min(1),
  port: z.number().int().min(1).max(65_535),
});

export const E2eRoutesExtraSchema = z.object({
  e2eRoutes: z.array(z.strictObject({ from: RouteEndpointSchema, to: RouteEndpointSchema })),
});
export type E2eRoutesExtra = z.infer<typeof E2eRoutesExtraSchema>;
