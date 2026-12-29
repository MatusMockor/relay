import { z } from 'zod';
import { parseToneName } from './skin-tone';
import { readStored, writeStored } from './stored-value';

const RECENT_KEY = 'relay.emoji.recent';
export const MAX_RECENT_EMOJI = 27;

const RecentEmojiSchema = z.array(z.string().min(1).max(200));

export const readRecentEmoji = (): readonly string[] =>
  readStored(RECENT_KEY, RecentEmojiSchema, []).slice(0, MAX_RECENT_EMOJI);

export const rememberEmoji = (name: string): void => {
  const base = parseToneName(name).name;
  const rest = readRecentEmoji().filter((item) => item !== base);
  writeStored(RECENT_KEY, [base, ...rest].slice(0, MAX_RECENT_EMOJI));
};
