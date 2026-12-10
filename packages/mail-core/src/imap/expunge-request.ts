import { type ExpungeRequest, ValidationError } from '@relay/engine';
import { ExpungeRequestSchema } from '@relay/shared/domain';

export const parseExpungeRequest = (request: ExpungeRequest): ExpungeRequest => {
  const parsed = ExpungeRequestSchema.safeParse(request);
  if (!parsed.success) {
    throw new ValidationError(`Invalid expunge request: ${parsed.error.message}`);
  }
  return parsed.data;
};
