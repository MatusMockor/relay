import { z } from 'zod';

const TRANSPORT_CODES = [
  'EADDRNOTAVAIL',
  'EAI_AGAIN',
  'EAUTH',
  'ECONNECTION',
  'ECONNREFUSED',
  'ECONNRESET',
  'EDNS',
  'EENVELOPE',
  'EHOSTUNREACH',
  'EMESSAGE',
  'ENETDOWN',
  'ENETUNREACH',
  'ENOTFOUND',
  'EPIPE',
  'EPROTOCOL',
  'ESOCKET',
  'ESTREAM',
  'ETIMEDOUT',
  'ETLS',
] as const;

const TransportErrorSchema = z.object({
  code: z.enum(TRANSPORT_CODES).optional().catch(undefined),
  responseCode: z.number().int().min(200).max(599).optional().catch(undefined),
  command: z
    .string()
    .transform((command) => command.split(' ')[0])
    .pipe(z.enum(['CONN', 'EHLO', 'HELO', 'STARTTLS', 'AUTH', 'MAIL', 'RCPT', 'DATA', 'API']))
    .optional()
    .catch(undefined),
});

export interface TransportFailure {
  readonly transport?: string;
  readonly response?: number;
  readonly command?: string;
}

const MAX_DEPTH = 5;

export const transportFailureOf = (error: unknown, depth = 0): TransportFailure => {
  if (!(error instanceof Error) || depth > MAX_DEPTH) {
    return {};
  }
  const { code, responseCode, command } = TransportErrorSchema.parse(error);
  if (code === undefined) {
    return transportFailureOf(error.cause, depth + 1);
  }
  return {
    transport: code,
    ...(responseCode === undefined ? {} : { response: responseCode }),
    ...(command === undefined ? {} : { command }),
  };
};
