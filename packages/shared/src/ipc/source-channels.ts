import { z } from 'zod';
import { SourceKeySchema } from '../domain/source-visibility';
import { invokeChannel } from './define';

export const sourceInvokeChannels = {
  'local.sources.setUp': invokeChannel(z.undefined(), z.array(SourceKeySchema)),
};
