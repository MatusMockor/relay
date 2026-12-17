// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { AttachmentMeta } from '@relay/shared';
import { AttachmentBlobCache } from '../src/features/attachments/viewer/attachment-blob-cache';
import {
  clickChip,
  contentRequests,
  expectViewerOf,
  installObjectUrls,
  openThread,
  PDF,
  type PlatformRecords,
  serveAttachments,
  syncedPlatform,
} from './support/attachment-viewer';
import { type ContractServer, startContractServer } from './support/contract-server';
import { renderApp, resetStores } from './support/render-app';

describe('attachment cache and prefetching', () => {
  let server: ContractServer;
  let records: PlatformRecords;

  beforeEach(async () => {
    resetStores();
    installObjectUrls();
    records = { saved: [], opened: [] };
    server = await startContractServer();
    serveAttachments(server);
  });

  afterEach(async () => {
    resetStores();
    await server.close();
  });

  it('keeps the blob cache across viewer reopen and chip download', async () => {
    renderApp({ platform: await syncedPlatform(server, records) });
    const attachments = await openThread();

    clickChip(attachments, 'faktura-11.pdf');
    const dialog = await expectViewerOf('faktura-11.pdf');
    await within(dialog).findByTitle('Dokument faktura-11.pdf');

    act(() => {
      fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });
    });
    expect(screen.queryByRole('dialog')).toBeNull();

    clickChip(attachments, 'faktura-11.pdf');
    const reopened = await expectViewerOf('faktura-11.pdf');
    await within(reopened).findByTitle('Dokument faktura-11.pdf');

    act(() => {
      fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });
    });
    act(() => {
      fireEvent.click(within(attachments).getByRole('button', { name: 'Stiahnuť faktura-11.pdf' }));
    });
    await waitFor(() => {
      expect(records.saved).toHaveLength(1);
    });
    expect(await records.saved[0]).toEqual({ name: 'faktura-11.pdf', bytes: PDF });
    expect(contentRequests(server, 'att-pdf')).toBe(1);
  });

  it('prefetches the next previewable attachment after the active one loads', async () => {
    renderApp({ platform: await syncedPlatform(server, records) });
    const attachments = await openThread();

    clickChip(attachments, 'faktura-11.pdf');
    const dialog = await expectViewerOf('faktura-11.pdf');
    await within(dialog).findByTitle('Dokument faktura-11.pdf');

    await waitFor(() => {
      expect(contentRequests(server, 'att-jpg')).toBe(1);
    });
    expect(contentRequests(server, 'att-docx')).toBe(0);
  });

  it('prefetches a previewable attachment on hover and reuses it on click', async () => {
    renderApp({ platform: await syncedPlatform(server, records) });
    const attachments = await openThread();
    const button = within(attachments).getByRole('button', {
      name: 'Zobraziť náhľad faktura-11.pdf',
    });

    act(() => {
      fireEvent.mouseEnter(button);
    });
    await waitFor(() => {
      expect(contentRequests(server, 'att-pdf')).toBe(1);
    });

    clickChip(attachments, 'faktura-11.pdf');
    const dialog = await expectViewerOf('faktura-11.pdf');
    await within(dialog).findByTitle('Dokument faktura-11.pdf');
    expect(contentRequests(server, 'att-pdf')).toBe(1);
  });

  it('evicts the least recently used entry when AttachmentBlobCache exceeds its byte budget', async () => {
    let calls = 0;
    const cache = new AttachmentBlobCache(
      (attachment) => {
        calls += 1;
        return Promise.resolve(new Blob([new Uint8Array(attachment.size)]));
      },
      { maxBytes: 15, maxEntries: 10 },
    );
    const meta = (id: string, size: number): AttachmentMeta => ({
      id: id as AttachmentMeta['id'],
      filename: `${id}.pdf`,
      contentType: 'application/pdf',
      size,
      contentId: null,
      inline: false,
    });
    const first = meta('att-1', 10);
    const second = meta('att-2', 10);

    await cache.load(first);
    await cache.load(second);
    await cache.load(second);
    await cache.load(first);

    expect(calls).toBe(3);
  });

  it('evicts a slow older download in LRU order when a newer download finishes first', async () => {
    let calls = 0;
    const holder: { resolve?: (blob: Blob) => void } = {};
    const slowPromise = new Promise<Blob>((resolve) => {
      holder.resolve = resolve;
    });
    const cache = new AttachmentBlobCache(
      (attachment) => {
        calls += 1;
        if (attachment.id === 'att-slow' && calls === 1) {
          return slowPromise;
        }
        return Promise.resolve(new Blob([new Uint8Array(attachment.size)]));
      },
      { maxBytes: 15, maxEntries: 10 },
    );
    const meta = (id: string, size: number): AttachmentMeta => ({
      id: id as AttachmentMeta['id'],
      filename: `${id}.pdf`,
      contentType: 'application/pdf',
      size,
      contentId: null,
      inline: false,
    });
    const slow = meta('att-slow', 10);
    const fast = meta('att-fast', 10);

    const slowPending = cache.load(slow);
    const fastBlob = await cache.load(fast);
    expect(fastBlob.size).toBe(10);

    holder.resolve?.(new Blob([new Uint8Array(10)]));
    const slowBlob = await slowPending;
    expect(slowBlob.size).toBe(10);

    await cache.load(fast);
    expect(calls).toBe(2);

    await cache.load(slow);
    expect(calls).toBe(3);
  });
});
