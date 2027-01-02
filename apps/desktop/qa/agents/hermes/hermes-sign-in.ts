import type { IncomingMessage } from 'node:http';
import { parseJsonOrNull } from '@relay/local-runtime';
import { z } from 'zod';
import type { DeskReply } from '../paperclip/desk-reply';

const PROTOCOL = 'hermes-gateway-v1';
const TICKET = 'hermes-gateway-ticket.';
const CODE = 'code-1';

const GrantSchema = z.object({ code: z.literal(CODE), code_verifier: z.string().min(1) });
const RefreshSchema = z.object({ refresh_token: z.string().min(1) });

export class HermesSignIn {
  readonly secrets: string[] = [];
  private rotations = 1;
  private accessToken = 'access-1';
  private refreshToken = 'refresh-1';
  private issued = 0;
  private readonly tickets = new Set<string>();

  answer({ headers, method, url }: IncomingMessage, raw: string): DeskReply {
    if (method !== 'POST') {
      return { status: 405, body: {} };
    }
    if (url === '/api/auth/ws-ticket') {
      return this.ticket(headers);
    }
    const body = parseJsonOrNull(raw);
    if (url === '/auth/native/token') {
      return GrantSchema.safeParse(body).success ? this.rotate() : { status: 400, body: {} };
    }
    if (url !== '/auth/native/refresh') {
      return { status: 404, body: {} };
    }
    const isCurrent = RefreshSchema.safeParse(body).data?.refresh_token === this.refreshToken;
    return isCurrent ? this.rotate() : { status: 401, body: {} };
  }

  accepts({ url, headers }: IncomingMessage): boolean {
    const protocols = (headers['sec-websocket-protocol'] ?? '').split(/,\s*/);
    const ticket = protocols.find((name) => name.startsWith(TICKET))?.slice(TICKET.length);
    return (
      url === '/api/ws' &&
      protocols.includes(PROTOCOL) &&
      ticket !== undefined &&
      this.tickets.delete(ticket)
    );
  }

  expire(): void {
    this.accessToken = 'expired';
    this.refreshToken = 'expired';
  }

  knows({ headers }: Pick<IncomingMessage, 'headers'>): boolean {
    return headers.authorization === `Bearer ${this.accessToken}`;
  }

  private ticket(headers: IncomingMessage['headers']): DeskReply {
    if (!this.knows({ headers })) {
      return { status: 401, body: { error: 'session_expired' } };
    }
    this.issued += 1;
    const ticket = `ticket-${String(this.issued)}`;
    this.tickets.add(ticket);
    return { status: 200, body: { ticket, ttl_seconds: 30 } };
  }

  private rotate(): DeskReply {
    this.rotations += 1;
    this.accessToken = `access-${String(this.rotations)}`;
    this.refreshToken = `refresh-${String(this.rotations)}`;
    this.secrets.push(this.accessToken, this.refreshToken);
    return {
      status: 200,
      body: { access_token: this.accessToken, refresh_token: this.refreshToken },
    };
  }
}
