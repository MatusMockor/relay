import type { SourceKind } from '@relay/agent-launch';
import { z } from 'zod';

const SOURCE_KINDS = ['discord', 'slack', 'mail', 'own'] as const satisfies readonly SourceKind[];

export const SourceKindSchema = z.enum(SOURCE_KINDS);
