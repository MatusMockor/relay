import type { IncomingMessage } from 'node:http';
import type { DeskReply } from '../paperclip/desk-reply';

const PROTOCOL = 'hermes-gateway-v1';
const TICKET = 'hermes-gateway-ticket.';
const CODE = 'code-1';

export class HermesSignIn {
  private rotations = 1;
  private accessToken = 'access-1';
  private refreshToken = 'refresh-1';
  private issued = 0;
  private readonly tickets = new Set<string>();

  answer({ url, headers }: IncomingMessage, raw: string): DeskReply {
    if (url === '/api/auth/ws-ticket') {
      return this.ticket(headers.authorization);
    }
    const body = JSON.parse(raw === '' ? '{}' : raw) as Record<string, string>;
    if (url === '/auth/native/token') {
      return body.code === CODE ? this.rotate() : { status: 400, body: {} };
    }
    return body.refresh_token === this.refreshToken ? this.rotate() : { status: 401, body: {} };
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

  private ticket(authorization: string | undefined): DeskReply {
    if (authorization !== `Bearer ${this.accessToken}`) {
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
    return {
      status: 200,
      body: { access_token: this.accessToken, refresh_token: this.refreshToken },
    };
  }
}
