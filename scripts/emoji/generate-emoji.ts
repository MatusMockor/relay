import { copyFile, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';
import { buildEmojiData, SourceEmojiSchema, SourceShortcodesSchema } from './emoji-data.ts';

const [source, target] = process.argv.slice(2);

const readJson = async (path: string): Promise<unknown> => JSON.parse(await readFile(path, 'utf8'));

const generate = async (from: string, to: string): Promise<void> => {
  const emoji = z.array(SourceEmojiSchema).parse(await readJson(join(from, 'en/compact.json')));
  const shortcodes = SourceShortcodesSchema.parse(
    await readJson(join(from, 'en/shortcodes/iamcal.json')),
  );
  const data = buildEmojiData(emoji, shortcodes);
  await writeFile(join(to, 'emoji.json'), `${JSON.stringify(data)}\n`);
  await copyFile(join(from, 'LICENSE'), join(to, 'emojibase-data.LICENSE'));
  console.log(`${Object.values(data).flat().length} emoji`);
};

if (source === undefined || target === undefined) {
  console.error('usage: node generate-emoji.ts <unpacked emojibase-data> <output directory>');
  process.exitCode = 2;
}

if (source !== undefined && target !== undefined) {
  await generate(source, target);
}
