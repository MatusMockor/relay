import { z } from 'zod';
import { type SkinTone, skinToneOf } from './skin-tone';
import { readStored, writeStored } from './stored-value';

const TONE_KEY = 'relay.emoji.skin-tone';

export const readPreferredSkinTone = (): SkinTone | null =>
  skinToneOf(readStored(TONE_KEY, z.number().nullable(), null));

export const storePreferredSkinTone = (tone: SkinTone | null): void => {
  writeStored(TONE_KEY, tone);
};
