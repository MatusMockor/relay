import { type ChatTs, ChatTsSchema } from '@relay/shared/domain';

export const isoOfTs = (ts: ChatTs): string => {
  const [seconds = '0', fraction = '0'] = ts.split('.');
  return new Date(Number(seconds) * 1000 + Number(fraction.slice(0, 3))).toISOString();
};

export const tsOrNull = (value: unknown): ChatTs | null => {
  const parsed = ChatTsSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
};
