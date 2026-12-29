// @vitest-environment jsdom
import { demoAiModels } from '@relay/client/demo';
import { DEFAULT_USER_SETTINGS, type UserSettings } from '@relay/shared';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createBrowserPlatform } from '../src/platform/BrowserPlatform';
import type { Platform } from '../src/platform/Platform';
import { setUi } from '../src/state/ui-store';
import { type ContractServer, startContractServer } from './support/contract-server';
import { tokens } from './support/fixtures';
import { renderApp, resetStores, storageWith } from './support/render-app';

const MODELS = demoAiModels('2026-12-29T08:00:00.000Z');
const CODEX_ASTRA = { runner: 'codex', model: 'gpt-6-astra', effort: null } as const;

const openAiSection = () => {
  act(() => {
    setUi({ overlay: { kind: 'settings', section: 'ai', adding: false } });
  });
  return screen.getByRole('dialog', { name: 'Nastavenia' });
};

describe('AI settings in synced mode', () => {
  let server: ContractServer;

  beforeEach(async () => {
    resetStores();
    server = await startContractServer();
  });

  afterEach(async () => {
    resetStores();
    await server.close();
  });

  const syncedPlatform = async (override: Partial<Platform> = {}): Promise<Platform> => {
    const base = createBrowserPlatform(
      storageWith({ mode: 'synced', activeServerUrl: server.url }),
    );
    await base.tokenStore(server.url).save(tokens('token-a'));
    return { ...base, ...override };
  };

  const waitForSync = async () => {
    await waitFor(() => {
      expect(server.requests.some((request) => request.key === 'threads.list')).toBe(true);
    });
  };

  const serveSettings = (ai: Partial<UserSettings['ai']>) => {
    server.handle('settings.get', () => ({
      body: { ...DEFAULT_USER_SETTINGS, ai: { ...DEFAULT_USER_SETTINGS.ai, ...ai } },
    }));
  };

  const aiLocationsOnceLoaded = async (sheet: HTMLElement, model: string) => {
    await within(sheet).findByRole('button', {
      name: new RegExp(`^Predvolený model: Codex, ${model}`),
    });
    return within(within(sheet).getByRole('radiogroup', { name: 'Kde beží AI' }))
      .getAllByRole('radio')
      .map((radio) => radio.textContent);
  };

  it('offers only server AI in a browser session', async () => {
    serveSettings({ location: 'server', defaultModel: CODEX_ASTRA });
    server.handle('ai.models', () => ({ body: MODELS }));
    renderApp({ platform: await syncedPlatform() });
    await waitForSync();
    expect(await aiLocationsOnceLoaded(openAiSection(), 'GPT-6 Astra')).toEqual(['Server']);
  });

  it('still shows a local AI location saved on another device in a browser session', async () => {
    serveSettings({ location: 'local', defaultModel: CODEX_ASTRA });
    renderApp({ platform: await syncedPlatform() });
    await waitForSync();
    expect(await aiLocationsOnceLoaded(openAiSection(), 'gpt-6-astra')).toEqual([
      'Server',
      'Lokálne',
    ]);
    expect(server.requests.some((request) => request.key === 'ai.models')).toBe(false);
  });

  it('lists the models of this computer when AI runs locally', async () => {
    serveSettings({ location: 'local', defaultModel: CODEX_ASTRA });
    const platform = await syncedPlatform({
      kind: 'electron',
      listLocalModels: () => Promise.resolve(MODELS),
    });
    renderApp({ platform });
    await waitForSync();

    expect(await aiLocationsOnceLoaded(openAiSection(), 'GPT-6 Astra')).toContain('Lokálne');
    expect(server.requests.some((request) => request.key === 'ai.models')).toBe(false);
  });

  it('keeps the saved model with an older server that has no model list', async () => {
    serveSettings({ location: 'server', defaultModel: CODEX_ASTRA });
    const missing = {
      status: 404,
      body: { error: { code: 'not_found', message: 'Cannot GET /ai/models' } },
    };
    server.handle('ai.models', () => missing);
    server.handle('ai.refreshModels', () => missing);
    renderApp({ platform: await syncedPlatform() });
    await waitForSync();
    const sheet = openAiSection();
    const trigger = await within(sheet).findByRole('button', {
      name: /^Predvolený model: Codex, gpt-6-astra, /,
    });

    act(() => {
      fireEvent.click(within(sheet).getByRole('button', { name: 'Obnoviť' }));
    });

    await waitFor(() => {
      expect(screen.getByRole('status').textContent).toContain('Server je starší');
    });
    expect(trigger.textContent).toBe('gpt-6-astra· nenainštalované');
  });

  it('tells the user to sign in to a server runner on the Relay server', async () => {
    server.handle('ai.runners', () => ({
      body: [
        {
          runner: 'claude',
          location: 'server',
          installed: true,
          authenticated: false,
          version: null,
          executablePath: '/usr/bin/claude',
        },
      ],
    }));
    renderApp({ platform: await syncedPlatform() });
    await waitForSync();
    const sheet = openAiSection();

    expect(
      await within(sheet).findByText(/Prihlás sa v termináli na serveri Relay príkazom/),
    ).toBeDefined();
    expect(within(sheet).getByRole('heading', { level: 3, name: 'Na serveri' })).toBeDefined();
  });
});
