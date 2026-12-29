import { setTimeout as delay } from 'node:timers/promises';
import type { InteractionApi, InteractionHandle, MessageView } from '../rest/interaction-api';
import { ComponentResponse } from './component-response';
import { timeUntilDefer } from './defer-window';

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

  begin(interaction: InteractionHandle): ComponentResponse {
    return new ComponentResponse(this.api, interaction, this.deferAfterMs);
  }

  private async withinWindow(
    interaction: InteractionHandle,
    work: Promise<MessageView>,
  ): Promise<MessageView | typeof TOO_SLOW> {
    const settled = new AbortController();
    try {
      return await Promise.race([
        work,
        delay(timeUntilDefer(interaction, this.deferAfterMs), TOO_SLOW, { signal: settled.signal }),
      ]);
    } finally {
      settled.abort();
    }
  }
}
