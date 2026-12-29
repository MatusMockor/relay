import { z } from 'zod';

export const TimestampSchema = z
  .string()
  .refine((value) => !Number.isNaN(Date.parse(value)), 'Invalid timestamp');

export const toIso = (value: string | number): string => new Date(value).toISOString();
