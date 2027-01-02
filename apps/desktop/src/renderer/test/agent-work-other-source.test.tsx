// @vitest-environment jsdom
import type { AgentOverviewSetup } from '@relay/shared';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SOURCES } from '../src/state/folders';
import { setUi, useUiStore } from '../src/state/ui-store';
import type { AgentBridgeStub } from './support/agent-bridge';
import { HERMES_WORK, PAPERCLIP_WORK } from './support/agent-work-bridge';
import { gate } from './support/gate';
import { DEFAULT_LIST_VIEWPORT, setListViewport } from './support/list-geometry';
import { click } from './support/messenger';
import {
  conversation,
  field,
  inWork,
  openWork,
  resetWork,
  settled,
  showWork,
} from './support/open-work';
import { frames, lineInView, scrollFeedTo, sidePanel } from './support/work-places';
import {
  HERMES_TITLE,
  hermesDetail,
  PAPERCLIP_TITLE,
  paperclipDetail,
  workMessage,
  workStub,
} from './support/work-fixture';

const OLD_TEXT = 'Obsah z pôvodného servera';
const NEW_TEXT = 'Obsah z nového servera';
const DOCUMENT_TITLE = 'Návrh na schválenie';
const FOREIGN = 'Cudzia správa';
const DRAFT = 'Rozpísaná odpoveď';
const VIEWPORT = 600;

const documentOf = (markdown: string) => ({
  report: { title: DOCUMENT_TITLE, markdown, at: null },
});

const announce = async (agents: AgentBridgeStub, setup: AgentOverviewSetup) => {
  agents.setup = setup;
  act(() => {
    agents.publish({ type: 'reset' });
  });
  await frames();
};

const moveToOtherServer = (agents: AgentBridgeStub) =>
  announce(agents, {
    ...agents.setup,
    config: {
      ...agents.setup.config,
      paperclip: {
        connection: { kind: 'direct', baseUrl: 'https://other.example.test' },
        webUrl: null,
      },
    },
  });

const signHermes = (agents: AgentBridgeStub, status: 'signedIn' | 'signedOut') =>
  announce(agents, {
    ...agents.setup,
    signIn: { ...agents.setup.signIn, hermes: { status, expiresAt: null } },
  });

const openDocument = () => {
  act(() => {
    setUi({ workDocument: 'report' });
  });
};

const historyOf = (count: number, text = 'Správa') =>
  hermesDetail({
    hasEarlier: true,
    entries: Array.from({ length: count }, (_, index) =>
      workMessage({ id: `message-${String(index)}`, markdown: `${text} ${String(index)}` }),
    ),
  });

describe('an opened run when its source becomes another one', () => {
  beforeEach(() => {
    resetWork();
    setListViewport(VIEWPORT);
  });
  afterEach(() => {
    setListViewport(DEFAULT_LIST_VIEWPORT);
    resetWork();
  });

  it('closes the document of the old server before the new task can be decided', async () => {
    const { stub, agents } = workStub(paperclipDetail());
    stub.documents = documentOf(OLD_TEXT);
    await showWork(stub, PAPERCLIP_WORK);
    openDocument();
    await screen.findByText(OLD_TEXT);

    stub.holdDetails = true;
    stub.documents = documentOf(NEW_TEXT);
    await moveToOtherServer(agents);
    expect(screen.queryByText(OLD_TEXT)).toBeNull();
    expect(inWork().queryByRole('button', { name: 'Schváliť' })).toBeNull();

    act(() => {
      stub.holdDetails = false;
      stub.setDetail(paperclipDetail({ sourceKey: 'paperclip-2' }));
    });
    await settled();
    expect(screen.queryByText(OLD_TEXT)).toBeNull();
    expect(useUiStore.getState().workDocument).toBeNull();
    openDocument();
    expect(await screen.findByText(NEW_TEXT)).toBeDefined();
  });

  it('closes the document also when the new server answers before the settings are read', async () => {
    const { stub } = workStub(paperclipDetail());
    stub.documents = documentOf(OLD_TEXT);
    await showWork(stub, PAPERCLIP_WORK);
    openDocument();
    await screen.findByText(OLD_TEXT);
    stub.documents = documentOf(NEW_TEXT);
    act(() => {
      stub.setDetail(paperclipDetail({ sourceKey: 'paperclip-2' }));
    });
    expect(screen.queryByText(OLD_TEXT)).toBeNull();
    expect(useUiStore.getState().workDocument).toBeNull();
  });

  it('takes the opened conversation off the screen after signing out and keeps the draft', async () => {
    const { stub, agents } = workStub(historyOf(80));
    await showWork(stub, HERMES_WORK);
    await frames();
    fireEvent.change(field(), { target: { value: DRAFT } });
    scrollFeedTo(1_500);
    await frames();
    const line = lineInView();
    expect(line).toMatch(/^message-/);

    stub.holdDetails = true;
    await signHermes(agents, 'signedOut');
    expect(screen.queryByRole('feed')).toBeNull();
    expect(conversation().textContent).not.toMatch(/Správa \d/);
    expect(sidePanel().queryByText(/Správa \d/)).toBeNull();
    expect(sidePanel().queryByRole('region', { name: HERMES_TITLE })).toBeNull();

    stub.holdDetails = false;
    await signHermes(agents, 'signedIn');
    await screen.findByRole('feed');
    await frames();
    expect(lineInView()).not.toBe(line);
    expect(field().value).toBe(DRAFT);
  });

  it('takes a run off the side panel when its source is hidden under it', async () => {
    const { stub } = workStub(paperclipDetail());
    await showWork(stub, PAPERCLIP_WORK);
    act(() => {
      setUi({ folder: SOURCES });
    });
    click(await screen.findByRole('button', { name: 'Skryť Paperclip' }));
    openWork(PAPERCLIP_WORK);
    openDocument();
    await frames();
    expect(screen.queryByRole('feed')).toBeNull();
    expect(sidePanel().queryByRole('region', { name: PAPERCLIP_TITLE })).toBeNull();
    expect(useUiStore.getState().workDocument).toBeNull();
  });

  it('drops an older page that the old account answers after the change', async () => {
    const { stub, agents } = workStub(historyOf(3));
    const old = gate();
    const empty = stub.page;
    stub.page = old.wait().then(() => ({
      entries: [workMessage({ id: 'foreign', markdown: FOREIGN })],
      hasEarlier: false,
    }));
    await showWork(stub, HERMES_WORK);
    await waitFor(() => {
      expect(stub.before).toEqual(['message-0']);
    });
    stub.page = empty;
    stub.holdDetails = true;
    await signHermes(agents, 'signedOut');
    stub.setDetail(historyOf(3));
    stub.holdDetails = false;
    await signHermes(agents, 'signedIn');
    await screen.findByRole('feed');
    await act(async () => {
      old.open();
      await old.wait();
    });
    await settled();
    expect(screen.queryByText(FOREIGN)).toBeNull();
  });

  it('never joins the history of the old server to the task of the new one', async () => {
    const { stub } = workStub(historyOf(3));
    stub.page = {
      entries: [workMessage({ id: 'foreign', markdown: FOREIGN })],
      hasEarlier: false,
    };
    await showWork(stub, HERMES_WORK);
    await screen.findByText(FOREIGN);
    stub.page = { entries: [], hasEarlier: false };
    act(() => {
      stub.setDetail({ ...historyOf(3), sourceKey: 'hermes-2' });
    });
    await settled();
    expect(screen.queryByText(FOREIGN)).toBeNull();
  });

  it('asks the new server where a link leads', async () => {
    const markdown = '[úloha](/UKA/issues/UKA-7)';
    const linked = paperclipDetail({ entries: [workMessage({ id: 'links', markdown })] });
    const { stub } = workStub(linked);
    stub.links = { '/UKA/issues/UKA-7': HERMES_WORK };
    await showWork(stub, PAPERCLIP_WORK);
    await inWork().findByRole('button', { name: 'úloha' });
    stub.links = {};
    act(() => {
      stub.setDetail({ ...linked, sourceKey: 'paperclip-2' });
    });
    await settled();
    expect(inWork().queryByRole('button', { name: 'úloha' })).toBeNull();
  });
});
