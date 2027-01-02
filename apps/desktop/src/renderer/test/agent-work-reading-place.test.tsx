// @vitest-environment jsdom
import { act, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AGENTS } from '../src/state/folders';
import { setUi } from '../src/state/ui-store';
import { HERMES_WORK, PAPERCLIP_WORK } from './support/agent-work-bridge';
import { DEFAULT_LIST_VIEWPORT, setListViewport } from './support/list-geometry';
import { inWork, openWork, resetWork, showWork } from './support/open-work';
import { frames, lineInView, list, missingToEnd, scrollFeedTo } from './support/work-places';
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

  const returnToRun = async (count: number) => {
    const { stub } = workStub(finishedOf(count));
    await showWork(stub, HERMES_WORK);
    await frames();
    leave();
    stub.holdDetails = true;
    openWork(HERMES_WORK);
    await screen.findByRole('feed', { name: HERMES_TITLE });
    await frames();
    return stub;
  };

  it.each([
    ['nothing new and a lower feed', 80, 25],
    ['one short message', 81, 0],
    ['one short message and a lower feed', 81, 25],
  ])('goes to the end and follows it after a return with %s', async (_, count, lower) => {
    const stub = await returnToRun(80);
    act(() => {
      setListViewport(VIEWPORT - lower);
      stub.setDetail(finishedOf(count));
    });
    await frames();
    expect(missingToEnd()).toBe(0);
    expect(newest()).toBeNull();
    act(() => {
      stub.setDetail(finishedOf(count + 5));
    });
    await frames();
    expect(missingToEnd()).toBe(0);
    expect(newest()).toBeNull();
  });

  it('goes to the end when the fresh detail comes right after the return', async () => {
    const { stub } = workStub(finishedOf(80));
    await showWork(stub, HERMES_WORK);
    await frames();
    leave();
    stub.holdDetails = true;
    openWork(HERMES_WORK);
    act(() => {
      stub.setDetail(finishedOf(81));
    });
    await frames();
    expect(missingToEnd()).toBe(0);
    expect(newest()).toBeNull();
  });

  it('offers the newest message wherever the end is not seen', async () => {
    const { stub } = workStub(finishedOf(80));
    await showWork(stub, HERMES_WORK);
    await frames();
    const end = list().scrollHeight - list().clientHeight;
    for (const missing of [0, 14, 15, 40, 60, 61]) {
      scrollFeedTo(end - missing);
      await frames();
      expect({ missing, offered: newest() !== null }).toEqual({ missing, offered: missing > 14 });
    }
  });
});
