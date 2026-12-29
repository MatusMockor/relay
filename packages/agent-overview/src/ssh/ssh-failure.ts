import { AgentSourceError } from '../core/agent-source-error';

const SSH_FAILURE_CODE = 255;

export const sshFailure = (error: Error & { code?: unknown }, stderr: string): AgentSourceError => {
  if (error.code === 'ENOENT') {
    return new AgentSourceError('offline', 'Na tomto počítači chýba program ssh.');
  }
  if (/permission denied/i.test(stderr)) {
    return new AgentSourceError('signInRequired', 'SSH server odmietol prihlásenie kľúčom.');
  }
  if (/host key verification failed/i.test(stderr)) {
    return new AgentSourceError(
      'signInRequired',
      'SSH server nie je overený. Pripoj sa naň raz cez Terminál.',
    );
  }
  if (error.code === SSH_FAILURE_CODE) {
    return new AgentSourceError('offline', 'SSH server je nedostupný.');
  }
  return new AgentSourceError('offline', 'Služba na SSH serveri neodpovedá.');
};
