import { createLocalCore, type LocalCore, type LocalCoreInput } from '@relay/local-runtime';
import type { AttachmentId } from '@relay/shared/domain';

type Attachments = LocalCore['services']['attachments'];

const countingAttachments = (real: Attachments, reads: AttachmentId[]): Attachments =>
  new Proxy(real, {
    get: (target, property, receiver) => {
      if (property !== 'content') {
        const value: unknown = Reflect.get(target, property, receiver);
        return value;
      }
      return (...args: Parameters<Attachments['content']>) => {
        reads.push(args[1]);
        return target.content(...args);
      };
    },
  });

export interface CountingCores {
  readonly reads: AttachmentId[];
  readonly cores: LocalCore[];
  create(input: LocalCoreInput): LocalCore;
}

export const countingCores = (): CountingCores => {
  const reads: AttachmentId[] = [];
  const cores: LocalCore[] = [];
  return {
    reads,
    cores,
    create: (input) => {
      const real = createLocalCore(input);
      const core: LocalCore = {
        ...real,
        services: {
          ...real.services,
          attachments: countingAttachments(real.services.attachments, reads),
        },
      };
      cores.push(core);
      return core;
    },
  };
};
