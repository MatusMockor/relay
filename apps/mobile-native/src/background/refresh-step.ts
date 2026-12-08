export type RefreshStep = { readonly ok: true } | { readonly ok: false; readonly reason: string };

export const REFRESHED: RefreshStep = { ok: true };

export const refreshFailed = (reason: string): RefreshStep => ({ ok: false, reason });
