// @vitest-environment jsdom
import { act, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AGENTS } from '../src/state/folders';
import { setUi } from '../src/state/ui-store';
import { HERMES_WORK, PAPERCLIP_WORK } from './support/agent-work-bridge';
import { DEFAULT_LIST_VIEWPORT, setListViewport } from './support/list-geometry';
import { inWork, openWork, resetWork, showWork } from './support/open-work';
import { frames, lineInView, scrollFeedTo } from './support/work-places';
import {
  HERMES_TITLE,
  hermesDetail,
  PAPERCLIP_TITLE,
  paperclipDetail,
  workMessage,
  workStub,
} from './support/work-fixture';

const VIEWPORT = 600;

const leave = () => {
  act(() => {
    setUi({ folder: AGENTS });
  });
};

const newest = () => inWork().queryByRole('button', { name: 'Na najnovšie' });

const finishedOf = (count: number) =>
  hermesDetail({
    state: 'done',
    entries: Array.from({ length: count }, (_, index) =>
      workMessage({ id: `message-${String(index)}`, markdown: `Správa ${String(index)}` }),
    ),
  });

describe('the place of reading in an opened run', () => {
  beforeEach(() => {
    resetWork();
    setListViewport(VIEWPORT);
  });
  afterEach(() => {
    setListViewport(DEFAULT_LIST_VIEWPORT);
    resetWork();
  });

  it('returns to the line where reading stopped and stays there with a fresh detail', async () => {
    const { stub } = workStub(finishedOf(80), paperclipDetail());
    await showWork(stub, HERMES_WORK);
    await frames();
    scrollFeedTo(1_500);
    await frames();
    const line = lineInView();
    expect(line).toMatch(/^message-/);
    openWork(PAPERCLIP_WORK);
    await screen.findByRole('feed', { name: PAPERCLIP_TITLE });
    openWork(HERMES_WORK);
    await screen.findByRole('feed', { name: HERMES_TITLE });
    await frames();
    expect(lineInView()).toBe(line);
    act(() => {
      stub.setDetail(finishedOf(90));
    });
    await frames();
    expect(lineInView()).toBe(line);
  });

  it('shows where reading ended when something came to the end since', async () => {
    const { stub } = workStub(finishedOf(80));
    await showWork(stub, HERMES_WORK);
    await frames();
    const line = lineInView();
    expect(line).toMatch(/^message-/);
    expect(newest()).toBeNull();
    leave();
    stub.holdDetails = true;
    openWork(HERMES_WORK);
    await screen.findByRole('feed', { name: HERMES_TITLE });
    await frames();
    expect(lineInView()).toBe(line);
    act(() => {
      stub.setDetail(finishedOf(90));
    });
    await frames();
    expect(lineInView()).toBe(line);
    expect(newest()).not.toBeNull();
  });

  it('stays where the owner moved before the fresh detail came', async () => {
    const { stub } = workStub(finishedOf(80));
    await showWork(stub, HERMES_WORK);
    await frames();
    leave();
    stub.holdDetails = true;
    openWork(HERMES_WORK);
    await screen.findByRole('feed', { name: HERMES_TITLE });
    await frames();
    scrollFeedTo(1_500);
    await frames();
    const line = lineInView();
    act(() => {
      stub.setDetail(finishedOf(90));
    });
    await frames();
    expect(lineInView()).toBe(line);
  });

  it('follows the end again when nothing came while the run was away', async () => {
    const { stub } = workStub(finishedOf(80));
    await showWork(stub, HERMES_WORK);
    await frames();
    const line = lineInView();
    leave();
    openWork(HERMES_WORK);
    await screen.findByRole('feed', { name: HERMES_TITLE });
    await frames();
    expect(lineInView()).toBe(line);
    act(() => {
      stub.setDetail(finishedOf(81));
    });
    await frames();
    expect(lineInView()).not.toBe(line);
    expect(newest()).toBeNull();
  });
});
