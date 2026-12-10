export const MAX_EXPUNGE_TARGETS = 500;

export interface ExpungeTarget {
  readonly uid: number;
  readonly messageId: string | null;
  readonly emailId: string | null;
}

export interface ExpungeRequest {
  readonly uidValidity: number;
  readonly targets: readonly ExpungeTarget[];
}

export interface ExpungeResult {
  readonly expunged: readonly number[];
  readonly absent: readonly number[];
  readonly mismatched: readonly number[];
  readonly remaining: readonly number[];
}
