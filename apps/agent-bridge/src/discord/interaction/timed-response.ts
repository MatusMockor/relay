import { setTimeout as delay } from 'node:timers/promises';
import type { InteractionApi, InteractionHandle, MessageView } from '../rest/interaction-api';

export const DEFER_AFTER_MS = 1_200;

const TOO_SLOW = Symbol('too-slow');

export class TimedResponse {
  constructor(
    private readonly api: InteractionApi,
    private readonly deferAfterMs: number,
  ) {}

  async reply(interaction: InteractionHandle, work: Promise<MessageView>): Promise<void> {
    const view = await this.withinWindow(interaction, work);
    if (view !== TOO_SLOW) {
      await this.api.reply(interaction, view);
      return;
    }
    await this.api.deferReply(interaction);
    await this.api.editOriginal(interaction, await work);
  }

  async update(interaction: InteractionHandle, work: Promise<MessageView>): Promise<void> {
    const view = await this.withinWindow(interaction, work);
    if (view !== TOO_SLOW) {
      await this.api.update(interaction, view);
      return;
    }
    await this.api.deferUpdate(interaction);
    await this.api.editOriginal(interaction, await work);
  }

  private async withinWindow(
    { receivedAt }: InteractionHandle,
    work: Promise<MessageView>,
  ): Promise<MessageView | typeof TOO_SLOW> {
    const remaining = Math.max(0, receivedAt + this.deferAfterMs - performance.now());
    const settled = new AbortController();
    try {
      return await Promise.race([work, delay(remaining, TOO_SLOW, { signal: settled.signal })]);
    } finally {
      settled.abort();
    }
  }
}
