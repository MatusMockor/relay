import { z } from 'zod';

export const E2eQuietLogsExtraSchema = z.object({ e2eQuietLogs: z.literal(true) });
export type E2eQuietLogsExtra = z.infer<typeof E2eQuietLogsExtraSchema>;
