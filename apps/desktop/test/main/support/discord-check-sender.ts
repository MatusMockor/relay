import {
  checkCommand,
  click,
  discordMessage,
  type FakeDiscord,
  type SentInteraction,
} from '@relay/discord-bridge/testing';
import { ResponseView } from '@relay/discord-bridge/testing/vitest';
import { expect, vi } from 'vitest';

const WAIT = { timeout: 15_000, interval: 30 };

const answered = async (discord: FakeDiscord, sent: SentInteraction): Promise<ResponseView> => {
  discord.sendInteraction(sent.payload);
  await vi.waitFor(() => {
    expect([...discord.callbacks(sent.id), ...discord.edits(sent.token)]).not.toEqual([]);
  }, WAIT);
  return latest(discord, sent);
};

const latest = (discord: FakeDiscord, { id, token }: SentInteraction): ResponseView =>
  new ResponseView(discord.edits(token).at(-1) ?? discord.callbacks(id).at(-1));

const withField = (discord: FakeDiscord, sent: SentInteraction, field: string) =>
  vi.waitFor(() => {
    const view = latest(discord, sent);
    expect(view.has(field)).toBe(true);
    return view;
  }, WAIT);

export const startCheck = async (
  discord: FakeDiscord,
  message: { readonly id: string; readonly text: string; readonly project: string },
): Promise<void> => {
  const command = checkCommand(discordMessage(message.id, message.text));
  await answered(discord, command);
  const picker = await withField(discord, command, 'project');
  const choice = click(picker.customId('project'), [picker.value('project', message.project)]);
  await answered(discord, choice);
  const chosen = await withField(discord, choice, 'start');
  await answered(discord, click(chosen.customId('start')));
};
