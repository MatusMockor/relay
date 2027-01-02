import type { AllowedCall } from '../../http/allowlist-transport';

const UUID = '[0-9a-fA-F]{8}-(?:[0-9a-fA-F]{4}-){3}[0-9a-fA-F]{12}';
const COMPANY = `/api/companies/${UUID}`;
const ISSUE = `/api/issues/${UUID}`;

const route = (
  method: AllowedCall['method'],
  path: string,
  params: readonly string[] = [],
): AllowedCall => ({ method, path: new RegExp(`^${path}$`), params });

export const PAPERCLIP_WORK_ROUTES: readonly AllowedCall[] = [
  route('GET', '/api/auth/get-session'),
  route('GET', '/api/companies'),
  route('GET', `${COMPANY}/agents`),
  route('GET', `${COMPANY}/search`, ['q', 'limit']),
  route('GET', `${COMPANY}/decisions`, ['status', 'limit']),
  route('GET', ISSUE),
  route('GET', `${ISSUE}/comments`, ['order', 'limit', 'after']),
  route('GET', `${ISSUE}/comments/${UUID}`),
  route('GET', `${ISSUE}/documents`),
  route('GET', `${ISSUE}/documents/[a-z0-9][a-z0-9_-]{0,63}`),
  route('GET', `${ISSUE}/(?:attachments|interactions|approvals|live-runs|runs)`),
  route('GET', `${ISSUE}/tree-control/state`),
  route('GET', `/api/attachments/${UUID}/content`),
  route('PATCH', ISSUE),
  route('POST', `${ISSUE}/comments`),
  route('POST', `${ISSUE}/stalled-review-decision`),
  route('POST', `${ISSUE}/interactions/${UUID}/(?:accept|reject|respond)`),
  route('POST', `/api/approvals/${UUID}/(?:approve|reject)`),
  route('POST', `${COMPANY}/issues`),
  route('POST', `${COMPANY}/issues/${UUID}/attachments`),
  route('POST', `/api/heartbeat-runs/${UUID}/cancel`),
  route('POST', `/api/agents/${UUID}/(?:resume|wakeup)`),
];
