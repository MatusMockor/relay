import type { AgentOverviewSetup, AgentWorkTargets, DeviceSettings } from '@relay/shared';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { expect } from 'vitest';
import { NewWorkDialog } from '../../src/features/new-work/NewWorkDialog';
import { type NewWorkRequest, openNewWork } from '../../src/features/new-work/open-new-work';
import { reloadLastChoice } from '../../src/features/new-work/state/last-choice';
import { reloadNewWork } from '../../src/features/new-work/state/new-work-store';
import { useUiStore } from '../../src/state/ui-store';
import { AgentBridgeStub, agentSnapshot } from './agent-bridge';
import { AgentWorkBridgeStub } from './agent-work-bridge';
import { LiveSettings } from './live-settings';
import { renderAgents } from './render-agents';
import { resetStores } from './render-app';

export const COMPANY = '11111111-1111-4111-8111-111111111111';
export const OTHER_COMPANY = '33333333-3333-4333-8333-333333333333';
export const WRITER = '44444444-4444-4444-8444-444444444444';
export const TESTER = '55555555-5555-4555-8555-555555555555';
export const ANALYST = '66666666-6666-4666-8666-666666666666';

export const SOURCE_KEYS = { hermes: 'hermes-1', paperclip: 'paperclip-1' } as const;

export const TARGETS: AgentWorkTargets = {
  sourceKeys: SOURCE_KEYS,
  hermes: [
    { profile: 'default', label: 'Predvolený' },
    { profile: 'vyskum', label: 'Výskum' },
  ],
  paperclip: [
    {
      companyId: COMPANY,
      name: 'Ukážková firma',
      agents: [
        { id: WRITER, name: 'Redaktor', paused: false, role: null },
        { id: TESTER, name: 'Tester', paused: true, role: null },
      ],
    },
    {
      companyId: OTHER_COMPANY,
      name: 'Druhá firma',
      agents: [{ id: ANALYST, name: 'Analytik', paused: false, role: null }],
    },
  ],
};

export const CONNECTED: AgentOverviewSetup = {
  config: {
    t3: null,
    hermes: { baseUrl: 'https://hermes.example.test', signInProvider: 'github' },
    paperclip: {
      connection: { kind: 'direct', baseUrl: 'https://paperclip.example.test' },
      webUrl: null,
    },
  },
  signIn: {
    t3: { status: 'signedOut', expiresAt: null },
    hermes: { status: 'signedIn', expiresAt: null },
  },
};

export const resetNewWork = (): void => {
  resetStores();
  reloadNewWork();
  reloadLastChoice();
};

export const restartRelay = (): void => {
  reloadNewWork();
  reloadLastChoice();
};

function Host() {
  const overlay = useUiStore((state) => state.overlay);
  return overlay?.kind === 'newWork' ? <NewWorkDialog request={overlay} /> : null;
}

export const newWorkFixture = () => {
  const agents = new AgentBridgeStub();
  agents.setup = CONNECTED;
  agents.overview = [agentSnapshot({ source: 'hermes' }), agentSnapshot({ source: 'paperclip' })];
  const work = new AgentWorkBridgeStub(agents.bridge);
  work.targets = TARGETS;
  return {
    agents,
    work,
    show: (hiddenSources: DeviceSettings['hiddenSources'] = []) => {
      renderAgents(
        <>
          <Host />
          <LiveSettings />
        </>,
        { bridge: work.bridge, hiddenSources },
      );
    },
  };
};
export type NewWorkFixture = ReturnType<typeof newWorkFixture>;

export const openDialog = async (
  source: NewWorkRequest['source'] = null,
  recipient: Omit<NewWorkRequest, 'source'> = {},
): Promise<HTMLElement> => {
  act(() => {
    openNewWork({ source, ...recipient });
  });
  return screen.findByRole('dialog', { name: 'Nová práca' });
};

export const tile = (dialog: HTMLElement, name: string) =>
  within(dialog).getByRole<HTMLButtonElement>('radio', { name });

export const textOf = (dialog: HTMLElement) =>
  within(dialog).getByRole<HTMLTextAreaElement>('textbox', { name: 'Zadanie' });

export const write = (dialog: HTMLElement, text: string): void => {
  act(() => {
    fireEvent.change(textOf(dialog), { target: { value: text } });
  });
};

export const actionIn = (dialog: HTMLElement, name: string) =>
  within(dialog).getByRole<HTMLButtonElement>('button', { name });

export const press = (element: Element, init: KeyboardEventInit): void => {
  act(() => {
    fireEvent.keyDown(element, init);
    fireEvent.keyUp(element, init);
  });
};

export const tap = (element: Element): void => {
  act(() => {
    fireEvent.click(element);
  });
};

export const tapWhenReady = async (dialog: HTMLElement, name: string): Promise<void> => {
  await waitFor(() => {
    expect(actionIn(dialog, name).disabled).toBe(false);
  });
  tap(actionIn(dialog, name));
};

const fieldOf = (dialog: HTMLElement, label: string) =>
  within(dialog).getByRole<HTMLSelectElement | HTMLInputElement>('combobox', { name: label });

export const pick = (dialog: HTMLElement, label: string, option: string): void => {
  const field = fieldOf(dialog, label);
  if (field instanceof HTMLInputElement) {
    act(() => {
      fireEvent.change(field, { target: { value: option } });
    });
    tap(screen.getByRole('option', { name: new RegExp(`^${option}`) }));
    return;
  }
  const { value } = within(field).getByRole<HTMLOptionElement>('option', { name: option });
  act(() => {
    fireEvent.change(field, { target: { value } });
  });
};

const shownIn = (field: HTMLSelectElement | HTMLInputElement): string =>
  field instanceof HTMLInputElement
    ? field.value || field.placeholder
    : (field.selectedOptions[0]?.textContent ?? '');

export const pickedIn = (dialog: HTMLElement, label: string): string =>
  shownIn(fieldOf(dialog, label));

export const waitForTargets = async (dialog: HTMLElement, label: string): Promise<void> => {
  await waitFor(() => {
    expect(within(dialog).getByRole<HTMLSelectElement>('combobox', { name: label }).disabled).toBe(
      false,
    );
  });
};

export const textFile = (name: string, text = 'ahoj'): File => {
  const bytes = new TextEncoder().encode(text);
  const file = new File([bytes], name, { type: 'text/plain' });
  return Object.assign(file, { arrayBuffer: () => Promise.resolve(bytes.slice().buffer) });
};

export const attach = (dialog: HTMLElement, files: readonly File[]): void => {
  const input = dialog.querySelector('input[type="file"]');
  expect(input).not.toBeNull();
  act(() => {
    fireEvent.change(input ?? dialog, { target: { files } });
  });
};

export const tapWhenFound = async (dialog: HTMLElement, name: string): Promise<void> => {
  tap(await within(dialog).findByRole('button', { name }));
};
