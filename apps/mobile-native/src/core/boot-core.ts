import { buildSnippet, domainToAsciiKind } from '@relay/mail-core';
import {
  type AttachmentFiles,
  type Channel,
  type CoreHost,
  type CoreHostInput,
  CoreLogLevelSchema,
  type FromCore,
  type MobileCoreOptions,
  safePost,
  startCoreHost,
} from '@relay/mobile-core';
import { createSocketLink, installSocketLink } from '@relay/react-native-node/sockets';
import type { CoreRuntime } from './core-runtime-setting';

const SocketLogLevelSchema = CoreLogLevelSchema.catch('warn');

const bootDescription = (runtime: CoreRuntime, files: AttachmentFiles | null): string =>
  JSON.stringify({
    runtime,
    attachmentFiles: files !== null,
    hermes: typeof Reflect.get(globalThis, 'HermesInternal') === 'object',
    idna: domainToAsciiKind,
    nfkc: 'ﬁ'.normalize('NFKC') === 'fi',
  });

export const bootCore = (
  channel: Channel<FromCore>,
  openDatabase: CoreHostInput['openDatabase'],
  runtime: CoreRuntime,
  files: AttachmentFiles | null,
  options: MobileCoreOptions = {},
  host: Pick<CoreHostInput, 'clock'> = {},
): CoreHost => {
  const sent = (message: FromCore): boolean =>
    safePost((outgoing: FromCore) => channel.post(outgoing), message);
  const post = (message: FromCore): void => {
    sent(message);
  };
  const link = createSocketLink(
    (message) => sent({ type: 'socket', message }),
    (level, line) => {
      post({ type: 'log', level: SocketLogLevelSchema.parse(level), line: `[sockets] ${line}` });
    },
  );
  installSocketLink(link);
  post({ type: 'log', level: 'info', line: `relay-core boot ${bootDescription(runtime, files)}` });
  return startCoreHost({
    channel,
    openDatabase,
    snippetBuilder: buildSnippet,
    sockets: link,
    ...(files === null ? {} : { files }),
    ...options,
    ...host,
  });
};
