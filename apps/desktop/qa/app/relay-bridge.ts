import assert from 'node:assert/strict';
import type { Page } from 'playwright';

interface BridgeAnswer {
  readonly ok: boolean;
  readonly data?: unknown;
  readonly error?: unknown;
}

interface BridgeWindow {
  readonly relay: {
    readonly invoke: (channel: string, input?: unknown) => Promise<BridgeAnswer>;
  };
}

export const invokeRelay = async (
  page: Page,
  channel: string,
  input?: unknown,
): Promise<unknown> => {
  const answer = await page.evaluate(
    (call) => (window as unknown as BridgeWindow).relay.invoke(call.channel, call.input),
    { channel, input },
  );
  assert.ok(answer.ok, `${channel} failed: ${JSON.stringify(answer.error)}`);
  return answer.data;
};
