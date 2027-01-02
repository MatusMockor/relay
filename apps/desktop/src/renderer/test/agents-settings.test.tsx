// @vitest-environment jsdom
import { hm } from '@relay/client';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { HermesSection } from '../src/features/settings/sections/HermesSection';
import { PaperclipSection } from '../src/features/settings/sections/PaperclipSection';
import { T3Section } from '../src/features/settings/sections/T3Section';
import { AgentBridgeStub, agentSnapshot } from './support/agent-bridge';
import { NOW, renderAgents } from './support/render-agents';
import { resetStores } from './support/render-app';

const T3_CONFIG = {
  mcpUrl: 'https://t3.example.test/mcp',
  webUrl: 'https://web.example.test',
  machineName: null,
};

function AgentSections({ adding = false }: { readonly adding?: boolean }) {
  return (
    <>
      <T3Section adding={adding} />
      <HermesSection adding={adding} />
      <PaperclipSection adding={adding} />
    </>
  );
}

const form = (name: string) => screen.findByRole('form', { name });

const fill = (scope: HTMLElement, label: string, value: string) => {
  act(() => {
    fireEvent.change(within(scope).getByLabelText(label), { target: { value } });
  });
};

const click = (scope: HTMLElement, role: 'button' | 'radio', name: string) => {
  act(() => {
    fireEvent.click(within(scope).getByRole(role, { name }));
  });
};

describe('agents settings', () => {
  let agents: AgentBridgeStub;

  beforeEach(() => {
    resetStores();
    agents = new AgentBridgeStub();
  });
  afterEach(resetStores);

  it('offers a hidden source only after it is shown again', async () => {
    renderAgents(<T3Section adding={false} />, { bridge: agents.bridge, hiddenSources: ['t3'] });
    await screen.findByText(/Zdroj je skrytý/);
    expect(screen.queryByRole('form')).toBeNull();

    await screen.findByRole('button', { name: 'Zobraziť T3 Code' });
    click(document.body, 'button', 'Zobraziť T3 Code');

    expect(await form('Nastaviť T3 Code')).toBeDefined();
  });

  it('says that agents need the desktop application', () => {
    renderAgents(<HermesSection adding />, { bridge: null });

    expect(
      screen.getByText('Hermes sa dá pripojiť len v aplikácii Relay pre počítač.'),
    ).toBeDefined();
    expect(screen.queryByRole('form')).toBeNull();
  });

  it('leads from the address of T3 Code to the pairing code and its command', async () => {
    renderAgents(<T3Section adding />, agents);
    const t3 = await form('Nastaviť T3 Code');
    expect(document.activeElement).toBe(within(t3).getByLabelText('Adresa MCP servera'));
    click(t3, 'button', 'Uložiť');
    fill(t3, 'Adresa MCP servera', T3_CONFIG.mcpUrl);
    click(t3, 'button', 'Uložiť');
    expect(document.activeElement).toBe(
      within(t3).getByLabelText('Adresa webu, kde sa otvárajú vlákna'),
    );
    fill(t3, 'Adresa webu, kde sa otvárajú vlákna', T3_CONFIG.webUrl);
    click(t3, 'button', 'Uložiť');

    const signIn = await form('Prihlásiť T3 Code');
    expect(document.activeElement).toBe(within(signIn).getByLabelText('Párovací kód'));
    expect(screen.getByText('t3 auth pairing create --scope orchestration:read')).toBeDefined();
  });

  it('explains wrong addresses and saves nothing', async () => {
    renderAgents(<AgentSections />, agents);
    const t3 = await form('Nastaviť T3 Code');
    fill(t3, 'Adresa MCP servera', 'http://t3.example.test/mcp');

    click(t3, 'button', 'Uložiť');

    expect(
      within(t3).getByText('Adresa musí začínať na https:// alebo smerovať na tento počítač.'),
    ).toBeDefined();
    expect(within(t3).getByText('Zadaj celú adresu webu T3 Code.')).toBeDefined();
    expect(agents.changes).toEqual([]);
  });

  it('saves T3 Code and signs in with a pairing code it does not keep', async () => {
    renderAgents(<AgentSections />, agents);
    const t3 = await form('Nastaviť T3 Code');
    fill(t3, 'Adresa MCP servera', ` ${T3_CONFIG.mcpUrl} `);
    fill(t3, 'Adresa webu, kde sa otvárajú vlákna', T3_CONFIG.webUrl);
    click(t3, 'button', 'Uložiť');

    const signIn = await form('Prihlásiť T3 Code');
    expect(agents.changes).toEqual([{ source: 't3', config: T3_CONFIG }]);
    agents.failure = 'Kód neplatí.';
    fill(signIn, 'Párovací kód', 'READ-1234');
    click(signIn, 'button', 'Prihlásiť');

    expect(await within(signIn).findByText('Kód neplatí.')).toBeDefined();
    expect(within(signIn).getByLabelText('Párovací kód')).toHaveProperty('value', '');

    agents.failure = null;
    fill(signIn, 'Párovací kód', 'READ-5678');
    click(signIn, 'button', 'Prihlásiť');

    expect(await screen.findByRole('button', { name: 'Odhlásiť T3 Code' })).toBeDefined();
    expect(agents.signIns).toEqual([{ source: 't3', pairingCode: 'READ-5678' }]);
  });

  it('signs in to Hermes and out again', async () => {
    agents.setup = {
      ...agents.setup,
      config: {
        ...agents.setup.config,
        hermes: { baseUrl: 'https://hermes.example.test', signInProvider: 'github' },
      },
    };
    renderAgents(<AgentSections />, agents);
    await screen.findByText('https://hermes.example.test');

    click(document.body, 'button', 'Prihlásiť Hermes');
    await screen.findByRole('button', { name: 'Odhlásiť Hermes' });
    click(document.body, 'button', 'Odhlásiť Hermes');

    expect(await screen.findByRole('button', { name: 'Prihlásiť Hermes' })).toBeDefined();
    expect(agents.signIns).toEqual([{ source: 'hermes' }]);
  });

  it('offers a new sign-in as soon as a service refuses the old one', async () => {
    agents.setup = {
      ...agents.setup,
      config: {
        ...agents.setup.config,
        t3: T3_CONFIG,
        hermes: { baseUrl: 'https://hermes.example.test', signInProvider: 'github' },
      },
    };
    agents.setStatus('t3', 'signedIn');
    agents.setStatus('hermes', 'signedIn');
    renderAgents(<AgentSections />, agents);
    await screen.findByRole('button', { name: 'Odhlásiť T3 Code' });

    agents.setStatus('t3', 'expired');
    agents.setStatus('hermes', 'expired');
    act(() => {
      agents.publish({
        type: 'source.changed',
        snapshot: agentSnapshot({ source: 't3', status: 'signInRequired' }),
      });
    });

    const signIn = await form('Prihlásiť T3 Code');
    expect(within(signIn).getByText('Prihlásenie už neplatí. Prihlás sa znova.')).toBeDefined();
    expect(screen.getByRole('button', { name: 'Prihlásiť Hermes' })).toBeDefined();
    expect(
      screen.getByText('Prihlásenie už neplatí. Prihlás sa znova v prehliadači.'),
    ).toBeDefined();
  });

  describe('while signed in to T3 Code', () => {
    const signedInUntil = (expiresAt: string) => {
      agents.setup = { ...agents.setup, config: { ...agents.setup.config, t3: T3_CONFIG } };
      agents.setStatus('t3', 'signedIn', expiresAt);
    };
    const inHours = (hours: number) => new Date(NOW.getTime() + hours * 3_600_000);

    it('says when the sign-in ends and renews it without signing out', async () => {
      const end = inHours(1);
      signedInUntil(end.toISOString());
      renderAgents(<T3Section adding={false} />, agents);
      await screen.findByText(`Prihlásené, vyprší dnes o ${hm(end)}`);
      expect(screen.queryByRole('form', { name: 'Prihlásiť T3 Code' })).toBeNull();

      click(document.body, 'button', 'Obnoviť prihlásenie T3 Code');
      const signIn = await form('Prihlásiť T3 Code');
      expect(document.activeElement).toBe(within(signIn).getByLabelText('Párovací kód'));
      expect(screen.getByRole('button', { name: 'Odhlásiť T3 Code' })).toBeDefined();
      agents.failure = 'Kód neplatí.';
      fill(signIn, 'Párovací kód', 'READ-1234');
      click(signIn, 'button', 'Prihlásiť');
      await within(signIn).findByText('Kód neplatí.');

      agents.failure = null;
      fill(signIn, 'Párovací kód', 'READ-5678');
      click(signIn, 'button', 'Prihlásiť');

      await waitFor(() => {
        expect(screen.queryByRole('form', { name: 'Prihlásiť T3 Code' })).toBeNull();
      });
      expect(agents.signIns).toEqual([{ source: 't3', pairingCode: 'READ-5678' }]);
    });

    it('asks for the code at once when the overview leads here to renew', async () => {
      signedInUntil(inHours(1).toISOString());
      renderAgents(<T3Section adding />, agents);

      const signIn = await form('Prihlásiť T3 Code');
      expect(document.activeElement).toBe(within(signIn).getByLabelText('Párovací kód'));
    });

    it('offers no renewal long before the end', async () => {
      signedInUntil(inHours(20 * 24).toISOString());
      renderAgents(<T3Section adding />, agents);
      await screen.findByText(/^Prihlásené, vyprší .+ 18\. 1\. o /);

      expect(screen.queryByRole('button', { name: 'Obnoviť prihlásenie T3 Code' })).toBeNull();
      expect(screen.queryByRole('form', { name: 'Prihlásiť T3 Code' })).toBeNull();
    });
  });

  it('refuses a Paperclip address with a path', async () => {
    renderAgents(<AgentSections />, agents);
    const paperclip = await form('Nastaviť Paperclip');
    fill(paperclip, 'Adresa Paperclipu', 'https://paperclip.example.test/ACM');
    click(paperclip, 'button', 'Uložiť');

    expect(
      within(paperclip).getByText('Zadaj len adresu servera, bez cesty za ňou.'),
    ).toBeDefined();
    expect(agents.changes).toEqual([]);
  });

  it('saves Paperclip behind SSH with checked ports', async () => {
    renderAgents(<AgentSections />, agents);
    const paperclip = await form('Nastaviť Paperclip');
    click(paperclip, 'radio', 'Cez SSH');
    fill(paperclip, 'SSH server', '-oProxyCommand=x');
    fill(paperclip, 'Port Paperclipu na serveri', '70000');
    click(paperclip, 'button', 'Uložiť');

    expect(within(paperclip).getByText('Zadaj platný názov alebo IP adresu.')).toBeDefined();
    expect(within(paperclip).getByText('Zadaj číslo portu od 1 do 65535.')).toBeDefined();
    expect(agents.changes).toEqual([]);

    fill(paperclip, 'SSH server', 'server.example.test');
    fill(paperclip, 'SSH používateľ (nepovinné)', 'agent');
    fill(paperclip, 'Port Paperclipu na serveri', '3100');
    click(paperclip, 'button', 'Uložiť');

    expect(await screen.findByText('Cez SSH agent@server.example.test, port 3100')).toBeDefined();
    expect(agents.changes).toEqual([
      {
        source: 'paperclip',
        config: {
          connection: {
            kind: 'ssh',
            target: { host: 'server.example.test', user: 'agent', port: null },
            servicePort: 3100,
          },
          webUrl: null,
        },
      },
    ]);
  });

  it('removes a source only after a confirmation', async () => {
    agents.setup = { ...agents.setup, config: { ...agents.setup.config, t3: T3_CONFIG } };
    renderAgents(<AgentSections />, agents);
    await screen.findByText(T3_CONFIG.mcpUrl);

    click(document.body, 'button', 'Odstrániť T3 Code');
    expect(agents.changes).toEqual([]);
    const dialog = await screen.findByRole('alertdialog', { name: 'Odstrániť T3 Code?' });
    act(() => {
      fireEvent.click(within(dialog).getByRole('button', { name: /Odstrániť/ }));
    });

    expect(await form('Nastaviť T3 Code')).toBeDefined();
    expect(agents.changes).toEqual([{ source: 't3', config: null }]);
  });
});
