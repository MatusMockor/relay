// @vitest-environment jsdom
import { MAIL_FRAME_SANDBOX } from '@relay/client/mail-html';
import type { AiRunRequest } from '@relay/shared';
import { act, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useUiStore } from '../src/state/ui-store';
import { openThreadBySubject } from './features-support';
import { answeringClient, installSelectionGeometry } from './support/answer-selection';
import { ask, openAiPane } from './support/chat-composer';
import { chatInputOf } from './support/manual-ai';
import { resetStores } from './support/render-app';
import { askBar, markText, pressPointer, withBody } from './support/source-selection';
import { renderSources } from './support/source-app';

const SUBJECT = 'Obed v piatok?';
const HTML = [
  '<style>p{color:red}</style>',
  '<script>window.top.document.title = "ukradnuté"</script>',
  '<p>Faktúra <b>číslo 42</b> je splatná v piatok.</p>',
  '<p onclick="window.top.document.title = 1">Suma je 300 eur.</p>',
].join('');

describe('asking about text marked in an HTML mail', () => {
  const requests: AiRunRequest[] = [];

  const mailFrame = (): HTMLIFrameElement => {
    const frame = document.querySelector<HTMLIFrameElement>('.html-mail iframe');
    expect(frame).not.toBeNull();
    return frame ?? document.createElement('iframe');
  };

  const frameDocument = (): Document => {
    const inner = mailFrame().contentDocument;
    expect(inner).not.toBeNull();
    return inner ?? document;
  };

  const showFramePage = () => {
    act(() => {
      const page = new DOMParser().parseFromString(mailFrame().srcdoc, 'text/html');
      const inner = frameDocument();
      inner.replaceChild(inner.adoptNode(page.documentElement), inner.documentElement);
      fireEvent.load(mailFrame());
    });
  };

  const pressInFrame = (key: string) => {
    act(() => {
      fireEvent.keyDown(frameDocument().body, { key });
    });
  };

  beforeEach(async () => {
    resetStores();
    requests.length = 0;
    installSelectionGeometry();
    await renderSources({
      demo: () =>
        withBody(answeringClient(requests, 'V piatok.'), { textBody: 'Text', htmlBody: HTML }),
    });
    await openThreadBySubject(SUBJECT);
    showFramePage();
    expect(frameDocument().body.textContent).toContain('je splatná');
    Object.defineProperty(frameDocument().defaultView?.Range.prototype, 'getBoundingClientRect', {
      configurable: true,
      value: () => new DOMRect(0, 0, 0, 0),
    });
  });

  afterEach(resetStores);

  it('quotes the marked text without weakening the frame', async () => {
    expect(mailFrame().getAttribute('sandbox')).toBe(MAIL_FRAME_SANDBOX);
    expect(MAIL_FRAME_SANDBOX).not.toContain('allow-scripts');
    expect(frameDocument().querySelector('script')).toBeNull();
    const markup = frameDocument().documentElement.outerHTML;
    markText(frameDocument().body, 'je splatná v piatok');
    expect(askBar()).not.toBeNull();
    expect(frameDocument().documentElement.outerHTML).toBe(markup);

    pressInFrame('q');
    expect(askBar()).toBeNull();
    expect(useUiStore.getState().rightTab).toBe('ai');
    expect(requests).toEqual([]);

    const input = chatInputOf(await ask(openAiPane(), 'Kedy?', requests));
    expect(input?.quote).toHaveLength(1);
    expect(input?.quote?.[0]).toMatchObject({
      text: 'je splatná v piatok',
      source: { kind: 'mail', subject: SUBJECT },
    });
    expect(input?.quote?.[0]?.before).toContain('číslo 42');
    expect(input?.quote?.[0]?.before).not.toContain('color');
  });

  it('hides on Escape inside the frame and on a click outside of it', () => {
    markText(frameDocument().body, 'je splatná');
    pressInFrame('Escape');
    expect(askBar()).toBeNull();
    expect(useUiStore.getState().openThreadId).not.toBeNull();

    markText(frameDocument().body, 'Suma je');
    expect(askBar()).not.toBeNull();
    pressPointer(document);
    expect(askBar()).toBeNull();
  });

  it('forgets the marked text when the mail is left', () => {
    markText(frameDocument().body, 'je splatná');
    act(() => {
      useUiStore.setState({ openThreadId: null });
    });
    expect(askBar()).toBeNull();
    expect(screen.queryByTitle('Mail')).toBeNull();
  });
});
