import { z } from 'zod';

export const HistoryHoldExtraSchema = z.object({ e2eHoldHistory: z.literal(true) });
export type HistoryHoldExtra = z.infer<typeof HistoryHoldExtraSchema>;
