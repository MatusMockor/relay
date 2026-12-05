import { z } from 'zod';
import { Base64ChunkSchema } from './base64-chunk';

const SocketIdSchema = z.number().int().nonnegative();
const PortSchema = z.number().int().min(1).max(65_535);

export const SocketToHostSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('connect'),
    id: SocketIdSchema,
    host: z.string().min(1),
    port: PortSchema,
    tls: z.boolean(),
    servername: z.string().min(1).optional(),
  }),
  z.object({
    type: z.literal('write'),
    id: SocketIdSchema,
    data: Base64ChunkSchema,
    whole: z.boolean(),
  }),
  z.object({ type: z.literal('upgrade'), id: SocketIdSchema, servername: z.string().min(1) }),
  z.object({ type: z.literal('pause'), id: SocketIdSchema }),
  z.object({ type: z.literal('resume'), id: SocketIdSchema }),
  z.object({ type: z.literal('end'), id: SocketIdSchema }),
  z.object({ type: z.literal('destroy'), id: SocketIdSchema }),
]);
export type SocketToHost = z.infer<typeof SocketToHostSchema>;

export const SocketToWorkerSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('connected'), id: SocketIdSchema, authorized: z.boolean() }),
  z.object({ type: z.literal('data'), id: SocketIdSchema, data: Base64ChunkSchema }),
  z.object({ type: z.literal('secured'), id: SocketIdSchema }),
  z.object({
    type: z.literal('error'),
    id: SocketIdSchema,
    code: z.string().min(1),
    message: z.string(),
  }),
  z.object({ type: z.literal('closed'), id: SocketIdSchema }),
  z.object({ type: z.literal('written'), id: SocketIdSchema, bytes: z.number().int().positive() }),
]);
export type SocketToWorker = z.infer<typeof SocketToWorkerSchema>;

export type SocketLog = (level: string, line: string) => void;

export const describeIssues = (error: z.ZodError): string =>
  error.issues.map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`).join('; ');
