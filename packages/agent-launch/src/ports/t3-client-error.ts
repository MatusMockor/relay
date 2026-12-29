export type T3ToolFailureCode =
  | 'capability_denied'
  | 'parent_not_active'
  | 'provider_unavailable'
  | 'model_unavailable'
  | 'runtime_mode_escalation_denied'
  | 'interaction_mode_escalation_denied'
  | 'task_not_found'
  | 'task_not_cancellable'
  | 'thread_not_found'
  | 'run_not_found'
  | 'thread_not_sendable'
  | 'thread_not_interruptible'
  | 'invalid_request'
  | 'orchestration_error'
  | 'thread_credential_required'
  | 'target_required';

export type T3ClientFailure =
  | { kind: 'sign-in-required' }
  | { kind: 'tool'; code: T3ToolFailureCode | null }
  | { kind: 'unreachable' }
  | { kind: 'reply-lost' }
  | { kind: 'protocol' };

export class T3ClientError extends Error {
  override readonly name = 'T3ClientError';

  constructor(
    readonly failure: T3ClientFailure,
    message: string,
    options?: ErrorOptions,
  ) {
    super(message, options);
  }
}
