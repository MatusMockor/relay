export const HERMES_WORK_METHODS = [
  'profiles.list',
  'session.active_list',
  'session.list',
  'session.transcript',
  'session.events.since',
  'session.resume',
  'session.detach',
  'session.create',
  'session.interrupt',
  'prompt.submit',
  'approval.respond',
  'clarify.respond',
  'clarify.lock',
  'image.attach_bytes',
  'file.attach',
] as const;

export type HermesWorkMethod = (typeof HERMES_WORK_METHODS)[number];

export const isHermesWorkMethod = (method: string): method is HermesWorkMethod =>
  HERMES_WORK_METHODS.some((known) => known === method);
