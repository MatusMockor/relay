import type { ChatBlock } from '@relay/shared/domain';
import { mrkdwnInlines } from './mrkdwn-inlines';
import { decodeText } from './slack-entities';
import type { SlackLabels } from './slack-labels';

const FENCE = /```\n?([\s\S]*?)\n?```/g;
const QUOTE = /^(?:&gt;|>) ?/;

interface LineRun {
  readonly quoted: boolean;
  readonly lines: string[];
}

const lineRuns = (text: string): LineRun[] => {
  const runs: LineRun[] = [];
  for (const line of text.split('\n')) {
    const quoted = QUOTE.test(line);
    const content = quoted ? line.replace(QUOTE, '') : line;
    const last = runs.at(-1);
    if (last?.quoted === quoted) {
      last.lines.push(content);
      continue;
    }
    runs.push({ quoted, lines: [content] });
  }
  return runs;
};

const proseBlocks = (text: string, labels: SlackLabels): ChatBlock[] =>
  lineRuns(text).flatMap(({ quoted, lines }): ChatBlock[] => {
    const body = lines.join('\n').replace(/^\n+|\n+$/g, '');
    if (body.trim() === '') {
      return [];
    }
    return [{ type: quoted ? 'quote' : 'paragraph', content: mrkdwnInlines(body, labels) }];
  });

export const mrkdwnBlocks = (text: string, labels: SlackLabels): ChatBlock[] => {
  const blocks: ChatBlock[] = [];
  let position = 0;
  for (const match of text.matchAll(FENCE)) {
    blocks.push(...proseBlocks(text.slice(position, match.index), labels));
    blocks.push({ type: 'code', text: decodeText(match[1] ?? '') });
    position = match.index + match[0].length;
  }
  return [...blocks, ...proseBlocks(text.slice(position), labels)];
};
