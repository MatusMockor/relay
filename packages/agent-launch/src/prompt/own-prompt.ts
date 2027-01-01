import type { AgentAction } from '../contract';
import { type LaunchPromptInput, MAX_STYLE_LENGTH } from './prompt-input';
import { clip } from './text';
import { workplaceLines } from './workplace-lines';

const MAX_INSTRUCTION_LENGTH = 90_000;

const LIMITS: Readonly<Record<AgentAction, readonly string[]>> = {
  check: ['Úloha: Iba skontrolovať.', 'Nemeň žiadne súbory.'],
  propose: ['Úloha: Navrhnúť riešenie.', 'Nemeň žiadne súbory, zmeny iba opíš.'],
  fix: [
    'Úloha: Spraviť zmeny vo vlastnej vetve a overiť ich.',
    'Pracuj iba v tomto worktree. Nerob push a nevytváraj PR.',
  ],
};

export const buildOwnPrompt = (input: LaunchPromptInput): string => {
  const { request } = input;
  const instruction = request.messages.map(({ text }) => text.trim()).join('\n\n');
  return [
    ...LIMITS[request.choice.action],
    ...workplaceLines(input),
    '',
    'Zadanie od používateľa:',
    clip(instruction, MAX_INSTRUCTION_LENGTH, '\n[text je skrátený]'),
    '',
    'Nič nikam neposielaj ani nezverejňuj: Discord, Slack, mail, ani nič iné.',
    '',
    'Na konci zhrň výsledok. Pri zisteniach a zmenách uveď súbor:riadok.',
    '',
    'Štýl zhrnutia:',
    clip(input.replyStyle.trim(), MAX_STYLE_LENGTH, '...'),
  ].join('\n');
};
