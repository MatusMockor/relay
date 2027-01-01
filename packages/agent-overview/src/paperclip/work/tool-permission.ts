import { z } from 'zod';
import { TimestampSchema } from '../../core/timestamp';

export const ToolActionSchema = z.object({
  toolDisplayName: z.string().min(1),
  appDisplayName: z.string().nullish(),
  risk: z.enum(['read', 'write', 'destructive']),
  previewMarkdown: z.string().min(1),
  argumentsSummaryJson: z.string(),
  expiresAt: TimestampSchema,
});
export type ToolAction = z.infer<typeof ToolActionSchema>;

const RISKS: Readonly<Record<ToolAction['risk'], string>> = {
  read: 'Len číta údaje.',
  write: 'Mení údaje.',
  destructive: 'Môže údaje nenávratne zmeniť alebo zmazať.',
};

const EXPIRY = new Intl.DateTimeFormat('sk-SK', { dateStyle: 'medium', timeStyle: 'short' });

const nameOf = ({ toolDisplayName, appDisplayName }: ToolAction): string =>
  appDisplayName ? `${toolDisplayName} (${appDisplayName})` : toolDisplayName;

export const toolNotes = (action: ToolAction): readonly string[] => [
  `Nástroj: ${nameOf(action)}`,
  RISKS[action.risk],
  `Žiadosť platí do ${EXPIRY.format(new Date(action.expiresAt))}.`,
];

export const toolCommand = ({ previewMarkdown, argumentsSummaryJson }: ToolAction): string =>
  [previewMarkdown, argumentsSummaryJson].filter((part) => part.trim() !== '').join('\n\n');
