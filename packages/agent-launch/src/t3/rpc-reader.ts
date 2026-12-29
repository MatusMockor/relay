import { parseRpcReply, type RpcReply } from './mcp-wire';

const EVENT_END = /\r?\n\r?\n/;

const eventData = (event: string): string =>
  event
    .split(/\r?\n/)
    .filter((line) => line.startsWith('data:'))
    .map((line) => line.slice('data:'.length).trimStart())
    .join('\n');

const findReply = (events: string[], id: number): RpcReply | null => {
  for (const event of events) {
    const reply = parseRpcReply(eventData(event), id);
    if (reply !== null) {
      return reply;
    }
  }
  return null;
};

const readStream = async (response: Response, id: number): Promise<RpcReply | null> => {
  if (response.body === null) {
    return null;
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let pending = '';
  for (let part = await reader.read(); !part.done; part = await reader.read()) {
    pending += decoder.decode(part.value, { stream: true });
    const events = pending.split(EVENT_END);
    pending = events.pop() ?? '';
    const reply = findReply(events, id);
    if (reply !== null) {
      reader.cancel().catch(() => undefined);
      return reply;
    }
  }
  return findReply([pending], id);
};

export const readRpcReply = async (response: Response, id: number): Promise<RpcReply | null> => {
  if (response.headers.get('content-type')?.includes('text/event-stream') === true) {
    return readStream(response, id);
  }
  return parseRpcReply(await response.text(), id);
};
