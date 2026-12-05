import { z } from 'zod';
import { type MailNavigationRequest, openWindowTarget } from './mail-navigation';

const NavigationEventSchema = z.object({
  url: z.string(),
  navigationType: z.string().optional(),
  isTopFrame: z.boolean().optional(),
});

const OpenWindowEventSchema = z.object({ targetUrl: z.string() });

export const readNavigationRequest = (event: unknown): MailNavigationRequest | null => {
  const parsed = NavigationEventSchema.safeParse(event);
  return parsed.success ? parsed.data : null;
};

export const readOpenWindowTarget = (event: unknown): string | null => {
  const parsed = OpenWindowEventSchema.safeParse(event);
  return parsed.success ? openWindowTarget(parsed.data.targetUrl) : null;
};
