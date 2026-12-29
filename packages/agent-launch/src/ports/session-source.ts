import type { T3Session } from '../contract';

export interface SessionSource {
  current(): Promise<T3Session>;
}
