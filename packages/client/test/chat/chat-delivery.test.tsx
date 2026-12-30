// @vitest-environment jsdom
import type { ChatClient } from '@relay/client';
import { createDemoChatClient, demoChatIds } from '@relay/client/demo';
import { createLocalChatClient } from '@relay/client/local';
import { useChatMessages, useChatThread, useSendChatMessage } from '@relay/client/react';
import {
  type ApiErrorBody,
  type ChatMessage,
  chatMention,
  type IpcResult,
  type RelayBridge,
  type SendChatMessageInput,
} from '@relay/shared';
import { act, cleanup, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { chatBridge } from '../support/chat-bridge';
import { renderChatHook } from '../support/chat-hook';

const SEND = 'local.chat.messages.send';
const LOST: ApiErrorBody = { code: 'internal', message: 'IPC transport failed' };

const MESSAGE: SendChatMessageInput = {
  conversationId: demoChatIds.general,
  threadTs: null,
  text: `${chatMention('U01PETER')} pozri *toto* <#C02RELEASES> <!here>`,
  alsoInChannel: false,
};

const lossyClient = (
  demo: ChatClient,
  { delivered, error = LOST }: { readonly delivered: boolean; readonly error?: ApiErrorBody },
): ChatClient => {
  const { bridge } = chatBridge(demo);
  const lose = async (send: () => Promise<unknown>): Promise<IpcResult<never>> => {
    if (delivered) {
      await send();
    }
    return { ok: false, error };
  };
  const invoke: RelayBridge['invoke'] = (channel, ...args) =>
    channel === SEND
      ? lose(() => bridge.invoke(channel, ...args))
      : bridge.invoke(channel, ...args);
  return createLocalChatClient({ ...bridge, invoke });
};

const openGeneral = async (client: ChatClient) => {
  const view = renderChatHook(client, () => ({
    messages: useChatMessages(demoChatIds.general).messages,
    send: useSendChatMessage(),
  }));
  await waitFor(() => {
    expect(view.result.current.messages.length).toBeGreaterThan(0);
  });
  return view;
};

const ownTexts = (messages: readonly ChatMessage[]) =>
  messages.filter((message) => message.isOwn).map((message) => message.text);

describe('chat message whose reply got lost', () => {
  afterEach(cleanup);

  it('is confirmed when the history shows it was delivered', async () => {
    const { result } = await openGeneral(lossyClient(createDemoChatClient(), { delivered: true }));

    const answer = await act(() => result.current.send.mutateAsync(MESSAGE));

    expect(answer.status).toBe('sent');
    await waitFor(() => {
      expect(ownTexts(result.current.messages)).toContain(
        '@Peter Novák pozri *toto* #nasadenia @here',
      );
    });
  });

  it('stays uncertain when the history does not show it', async () => {
    const { result } = await openGeneral(lossyClient(createDemoChatClient(), { delivered: false }));

    expect(await act(() => result.current.send.mutateAsync(MESSAGE))).toEqual({
      status: 'uncertain',
    });
  });

  it('is not confirmed by an older message with the same text', async () => {
    const demo = createDemoChatClient();
    await demo.sendMessage(MESSAGE);
    const { result } = await openGeneral(lossyClient(demo, { delivered: false }));

    expect(await act(() => result.current.send.mutateAsync(MESSAGE))).toEqual({
      status: 'uncertain',
    });
  });

  it('stays uncertain when the history cannot be read', async () => {
    const demo = createDemoChatClient();
    let broken = false;
    const { result } = await openGeneral({
      ...demo,
      listMessages: (input) =>
        broken ? Promise.reject(new Error('spadlo')) : demo.listMessages(input),
      sendMessage: () => {
        broken = true;
        return Promise.reject(new Error('spojenie spadlo'));
      },
    });

    expect(await act(() => result.current.send.mutateAsync(MESSAGE))).toEqual({
      status: 'uncertain',
    });
  });

  it('is looked up in its thread', async () => {
    const demo = createDemoChatClient();
    const { messages } = await demo.listMessages({
      conversationId: demoChatIds.general,
      before: null,
      limit: 50,
    });
    const threadTs = messages.find((message) => message.replyCount > 0)?.ts ?? '';
    const { result } = renderChatHook(lossyClient(demo, { delivered: true }), () => ({
      thread: useChatThread(demoChatIds.general, threadTs).data,
      send: useSendChatMessage(),
    }));
    await waitFor(() => {
      expect(result.current.thread).toHaveLength(4);
    });

    const answer = await act(() => result.current.send.mutateAsync({ ...MESSAGE, threadTs }));

    expect(answer).toMatchObject({ status: 'sent', message: { threadTs } });
  });

  it('does not hide a send that Slack refused', async () => {
    const error: ApiErrorBody = { code: 'forbidden', message: 'Kanál je archivovaný' };
    const client = lossyClient(createDemoChatClient(), { delivered: false, error });
    const { result } = await openGeneral(client);

    await act(async () => {
      await expect(result.current.send.mutateAsync(MESSAGE)).rejects.toMatchObject(error);
    });
  });
});
