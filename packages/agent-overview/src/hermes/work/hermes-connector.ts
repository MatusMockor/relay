import type { HermesTickets } from '../hermes-ticket-source';
import { hermesUrl } from '../hermes-url';
import { HermesWorkSocket } from './hermes-work-socket';

export class HermesConnector {
  constructor(
    private readonly tickets: HermesTickets,
    private readonly baseUrl: string,
    private readonly lifetime: AbortSignal,
  ) {}

  async open(signal: AbortSignal): Promise<HermesWorkSocket> {
    const opening = AbortSignal.any([signal, this.lifetime]);
    const ticket = await this.tickets.take(opening);
    return HermesWorkSocket.open(this.url(), ticket, opening, this.lifetime);
  }

  private url(): URL {
    const url = hermesUrl(this.baseUrl, '/api/ws');
    url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
    return url;
  }
}
