import { NotImplementedError, type UnsubscribeSender } from '@relay/engine';

export const unavailableUnsubscribeSender: UnsubscribeSender = {
  sendOneClick: () => Promise.reject(new NotImplementedError('One-click unsubscribe')),
};
