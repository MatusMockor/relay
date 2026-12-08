import { z } from 'zod';

export const GoogleIosClientIdSchema = z
  .string()
  .regex(/^[0-9]+-[a-z0-9]+\.apps\.googleusercontent\.com$/);
