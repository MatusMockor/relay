const SECOND = 1_000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export type ChatTemperature = 'hot' | 'warm' | 'cold';

export type ChatIntervals = Readonly<Record<ChatTemperature, number>>;

export interface ChatCadence {
  readonly tickMs: number;
  readonly historyCallsPerMinute: number;
  readonly readStateCallsPerMinute: number;
  readonly maxBurst: number;
  readonly polling: ChatIntervals;
  readonly live: ChatIntervals;
  readonly readState: ChatIntervals;
  readonly hotLimit: number;
  readonly warmLimit: number;
  readonly openedForMs: number;
  readonly hotForMs: number;
  readonly warmForMs: number;
  readonly reopenAfterMs: number;
  readonly directoryMs: number;
  readonly directoryRetryMs: number;
  readonly peopleMs: number;
  readonly retentionMs: number;
  readonly liveWaitMs: number;
  readonly stableAfterMs: number;
  readonly stopWaitMs: number;
}

export const DEFAULT_CHAT_CADENCE: ChatCadence = {
  tickMs: 10 * SECOND,
  historyCallsPerMinute: 40,
  readStateCallsPerMinute: 30,
  maxBurst: 10,
  polling: { hot: 30 * SECOND, warm: 5 * MINUTE, cold: HOUR },
  live: { hot: 5 * MINUTE, warm: HOUR, cold: HOUR },
  readState: { hot: MINUTE, warm: 15 * MINUTE, cold: 15 * MINUTE },
  hotLimit: 10,
  warmLimit: 40,
  openedForMs: 30 * MINUTE,
  hotForMs: DAY,
  warmForMs: 7 * DAY,
  reopenAfterMs: 30 * SECOND,
  directoryMs: 10 * MINUTE,
  directoryRetryMs: MINUTE,
  peopleMs: 6 * HOUR,
  retentionMs: 6 * HOUR,
  liveWaitMs: 10 * SECOND,
  stableAfterMs: MINUTE,
  stopWaitMs: 3 * SECOND,
};
