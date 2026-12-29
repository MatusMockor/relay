export interface CheckResult {
  readonly status: 'ok' | 'warning' | 'failed';
  readonly detail: string;
}

export interface DoctorCheck {
  readonly name: string;
  run(): Promise<CheckResult>;
}

export const passed = (detail: string): CheckResult => ({ status: 'ok', detail });
export const warned = (detail: string): CheckResult => ({ status: 'warning', detail });
export const failed = (detail: string): CheckResult => ({ status: 'failed', detail });
