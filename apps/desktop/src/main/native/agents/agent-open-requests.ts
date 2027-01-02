import type { AgentRunOpenRequest } from '@relay/shared/domain';
import { LatestRequestFeed } from '../../events/latest-request-feed';

const MAX_BUFFERED_REQUESTS = 10;

export class AgentOpenRequests {
  private readonly feed = new LatestRequestFeed<AgentRunOpenRequest>(MAX_BUFFERED_REQUESTS);

  request(request: AgentRunOpenRequest): void {
    this.feed.request(request);
  }

  stream(signal: AbortSignal): AsyncGenerator<AgentRunOpenRequest> {
    return this.feed.stream(signal);
  }
}
