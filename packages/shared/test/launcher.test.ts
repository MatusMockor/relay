import { describe, expect, it } from 'vitest';
import {
  LauncherOutcomeSchema,
  LauncherServerUrlSchema,
  LauncherSignInInputSchema,
} from '../src/domain';
import { ipcInvokeChannels } from '../src/ipc';

describe('launcher contract', () => {
  it.each([
    'https://t3.example.com',
    'https://t3.example.com/mcp',
    ' https://t3.example.com ',
    'http://127.0.0.1:3773',
    'http://localhost:3773/mcp',
    'http://[::1]:3773',
  ])('accepts the server address %s', (address) => {
    expect(LauncherServerUrlSchema.safeParse(address).success).toBe(true);
  });

  it.each([
    'http://t3.example.com',
    'http://127.0.0.1.example.com',
    'https://user:secret@t3.example.com',
    'https://t3.example.com/?token=1',
    'https://t3.example.com/#code',
    'file:///etc/passwd',
    't3.example.com',
    '',
  ])('refuses the server address "%s"', (address) => {
    expect(LauncherServerUrlSchema.safeParse(address).success).toBe(false);
  });

  it('refuses a blank pairing code', () => {
    const input = { serverUrl: 'https://t3.example.com', pairingCode: '  ', allowEdits: false };
    expect(LauncherSignInInputSchema.safeParse(input).success).toBe(false);
  });

  it('opens finished threads only over https', () => {
    const outcome = { status: 'started', environmentId: 'env', threadId: 'thread' };
    const accepts = (url: string) => LauncherOutcomeSchema.safeParse({ ...outcome, url }).success;
    expect(accepts('https://app.example.com/thread')).toBe(true);
    expect(accepts('file:///Applications')).toBe(false);
  });

  it('never returns the session token to the renderer', () => {
    const { output } = ipcInvokeChannels['local.launcher.connection'];
    const parsed = output.parse({
      serverUrl: 'https://t3.example.com',
      state: 'active',
      expiresAt: null,
      allowsEdits: true,
      accessToken: 'token',
    });
    expect(parsed).not.toHaveProperty('accessToken');
  });
});
