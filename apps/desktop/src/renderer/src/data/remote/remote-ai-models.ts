import { type AiAssistant, MailClientError } from '@relay/client';
import { api } from '@relay/shared';
import type { HttpApi } from './HttpApi';

export const OUTDATED_MODELS =
  'Server je starší a zoznam modelov nevie poskytnúť. Aktualizuj server.';

const isMissingRoute = (error: unknown): boolean =>
  error instanceof MailClientError && error.status === 404;

export const createRemoteAiModels = (
  http: HttpApi,
): Pick<AiAssistant, 'listAiModels' | 'refreshAiModels'> => ({
  listAiModels: () =>
    http.call(api.ai.models, {}).catch((error: unknown) => {
      if (isMissingRoute(error)) {
        return [];
      }
      throw error;
    }),
  refreshAiModels: () =>
    http.call(api.ai.refreshModels, {}).catch((error: unknown) => {
      throw isMissingRoute(error)
        ? new MailClientError({ code: 'not_implemented', message: OUTDATED_MODELS }, 404)
        : error;
    }),
});
