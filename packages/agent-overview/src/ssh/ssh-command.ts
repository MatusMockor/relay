import { NetworkPortSchema, type SshTarget, SshTargetSchema } from '@relay/shared/domain';

const REMOTE_HOST = '127.0.0.1';

const OPTIONS = [
  'BatchMode=yes',
  'ConnectTimeout=8',
  'ServerAliveInterval=5',
  'ServerAliveCountMax=2',
  'ClearAllForwardings=yes',
  'ForwardAgent=no',
  'PermitLocalCommand=no',
];

export const sshForwardArguments = (target: SshTarget, servicePort: number): string[] => {
  const { host, user, port } = SshTargetSchema.parse(target);
  return [
    '-T',
    ...OPTIONS.flatMap((option) => ['-o', option]),
    ...(port === null ? [] : ['-p', String(port)]),
    '--',
    user === null ? host : `${user}@${host}`,
    'nc',
    REMOTE_HOST,
    String(NetworkPortSchema.parse(servicePort)),
  ];
};
