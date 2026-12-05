import type { MessageParser, ParsedMessage } from '../../../src';

export class CountingMessageParser implements MessageParser {
  calls = 0;

  constructor(private readonly inner: MessageParser) {}

  parse(source: Uint8Array): Promise<ParsedMessage> {
    this.calls += 1;
    return this.inner.parse(source);
  }
}
