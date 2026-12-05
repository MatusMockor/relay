import type { ParsedMessage } from '../../model/parsed-message';
import type { HydratedBody, HydrationCandidate } from '../../ports/message-body-store';
import type { IdGenerator } from '../../ports/id-generator';
import type { MessageParser } from '../../ports/message-parser';
import { sameMessageId } from '../shared/verified-message-read';
import { alignAttachments } from './hydrated-attachments';

export type HydrationParseInput = Pick<HydrationCandidate, 'messageIdHeader' | 'attachments'>;

export class HydrationParse {
  constructor(
    private readonly parser: MessageParser,
    private readonly ids: IdGenerator,
  ) {}

  async parse(source: Uint8Array, candidate: HydrationParseInput): Promise<HydratedBody | null> {
    const parsed = await this.parsedFor(source, candidate);
    if (parsed === null) {
      return null;
    }
    const aligned = alignAttachments(candidate.attachments, parsed.attachments, this.ids);
    return { ...this.textOf(parsed), attachments: aligned.attachments };
  }

  async parseText(
    source: Uint8Array,
    candidate: HydrationParseInput,
  ): Promise<HydratedBody | null> {
    const parsed = await this.parsedFor(source, candidate);
    return parsed === null ? null : { ...this.textOf(parsed), attachments: candidate.attachments };
  }

  private async parsedFor(
    source: Uint8Array,
    candidate: HydrationParseInput,
  ): Promise<ParsedMessage | null> {
    const parsed = await this.parser.parse(source).catch(() => null);
    return parsed !== null && sameMessageId(candidate, parsed) ? parsed : null;
  }

  private textOf(parsed: ParsedMessage): Omit<HydratedBody, 'attachments'> {
    return { textBody: parsed.textBody, htmlBody: parsed.htmlBody, snippet: parsed.snippet };
  }
}
