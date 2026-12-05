import { createDemoMailClient } from '@relay/client/demo';
import { type AttachmentMeta, AttachmentIdSchema } from '@relay/shared';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { z } from 'zod';
import { type Cleanups, startAttachmentCore } from '../../../../test/support/attachment-core';
import { clearAttachmentCache, filesInCache } from '../../../../test/support/cached-files';
import {
  demoClientWith,
  NEWSLETTER_SUBJECT,
  patchLastMessage,
} from '../../../../test/support/demo-threads';
import { findRowFor } from '../../../../test/support/inbox-driver';
import { RecordingAttachmentOpener } from '../../../../test/support/recording-attachment-opener';
import { renderApp, renderWithClient, testServices } from '../../../../test/support/render-app';
import { ExpoAttachmentCache } from '../../../platform/attachment-cache';
import { createAttachmentOpener } from '../../../platform/attachment-opener';
import { AttachmentList } from '../AttachmentList';

jest.setTimeout(60_000);

const MinHeightSchema = z.object({ minHeight: z.number() });

const meta = (id: string, patch: Partial<AttachmentMeta>): AttachmentMeta => ({
  id: AttachmentIdSchema.parse(id),
  filename: null,
  contentType: 'application/octet-stream',
  size: 0,
  contentId: null,
  inline: false,
  ...patch,
});

const LISTED: readonly AttachmentMeta[] = [
  meta('att_pdf', { filename: 'zmluva.pdf', contentType: 'application/pdf', size: 1_200_000 }),
  meta('att_logo', {
    filename: 'logo.png',
    contentType: 'image/png',
    contentId: 'logo',
    inline: true,
  }),
  meta('att_sheet', { filename: 'tabuľka.xlsx', size: 2_500 }),
  meta('att_blank', { size: 512 }),
];

const openButtonState = (name: string): unknown =>
  screen.getByRole('button', { name: `Otvoriť ${name}` }).props.accessibilityState;

const pendingShares = () => {
  const releases: (() => void)[] = [];
  let calls = 0;
  return {
    releases,
    share: (): Promise<void> => {
      calls += 1;
      if (calls === 1) {
        return Promise.reject(new Error('share sheet failed'));
      }
      return new Promise((resolve) => {
        releases.push(resolve);
      });
    },
  };
};

describe('AttachmentList', () => {
  const cleanups: Cleanups = [];

  afterEach(async () => {
    for (const cleanup of cleanups.splice(0).reverse()) {
      await cleanup();
    }
    clearAttachmentCache();
  });

  it('lists only non-inline attachments with Slovak sizes', async () => {
    await renderWithClient(createDemoMailClient(), <AttachmentList attachments={LISTED} />);

    const open = screen
      .getAllByRole('button')
      .map((button) => z.string().parse(button.props.accessibilityLabel));
    expect(open).toEqual([
      'Otvoriť zmluva.pdf',
      'Otvoriť tabuľka.xlsx',
      'Otvoriť Príloha bez názvu',
    ]);
    expect(screen.queryByText('logo.png')).toBeNull();
    expect(screen.getByText('1,2 MB')).toBeTruthy();
    expect(screen.getByText('2,5 kB')).toBeTruthy();
    expect(screen.getByText('512 B')).toBeTruthy();
    const button = screen.getByRole('button', { name: 'Otvoriť zmluva.pdf' });
    const { minHeight } = MinHeightSchema.parse(StyleSheet.flatten(button.props.style));
    expect(minHeight).toBeGreaterThanOrEqual(44);
  });

  it('renders nothing when every attachment is inline', async () => {
    await renderWithClient(
      createDemoMailClient(),
      <AttachmentList attachments={LISTED.filter((attachment) => attachment.inline)} />,
    );

    expect(screen.queryByTestId('attachment-list')).toBeNull();
  });

  it('lists the attachments of the open message and opens one', async () => {
    const client = demoClientWith((state) => {
      patchLastMessage(state, NEWSLETTER_SUBJECT, { attachments: [...LISTED] });
    });
    const attachments = new RecordingAttachmentOpener(true);
    await renderApp(client, { ...testServices(client), attachments });
    await fireEvent.press(await findRowFor(NEWSLETTER_SUBJECT));

    await fireEvent.press(await screen.findByRole('button', { name: 'Otvoriť zmluva.pdf' }));

    expect(attachments.opened.map(({ id }) => id)).toEqual(['att_pdf']);
    expect(screen.queryByText('logo.png')).toBeNull();
    await waitFor(() => {
      expect(openButtonState('zmluva.pdf')).toMatchObject({ busy: true });
    });
    await act(() => {
      attachments.release();
    });
    await waitFor(() => {
      expect(openButtonState('zmluva.pdf')).toMatchObject({ busy: false });
    });
  });

  it('shows the error under the item and retries', async () => {
    const core = await startAttachmentCore(
      {
        subject: 'Zmluva',
        text: 'Posielam zmluvu.',
        attachments: [{ filename: 'zmluva.pdf', content: Buffer.from('%PDF-1.7 zmluva') }],
      },
      cleanups,
    );
    const shares = pendingShares();
    const attachments = createAttachmentOpener({
      bridge: core.connection.bridge,
      cache: new ExpoAttachmentCache(),
      share: shares.share,
    });
    await renderWithClient(core.client, <AttachmentList attachments={core.message.attachments} />, {
      ...testServices(core.client),
      attachments,
    });

    await fireEvent.press(screen.getByRole('button', { name: 'Otvoriť zmluva.pdf' }));
    expect(
      await screen.findByText('Prílohu sa nepodarilo otvoriť.', {}, { timeout: 10_000 }),
    ).toBeTruthy();
    expect(filesInCache()).toEqual([]);

    await fireEvent.press(screen.getByRole('button', { name: 'Skúsiť znova' }));
    await waitFor(
      () => {
        expect(shares.releases).toHaveLength(1);
      },
      { timeout: 10_000 },
    );
    await waitFor(() => {
      expect(openButtonState('zmluva.pdf')).toMatchObject({ busy: true });
    });
    expect(screen.queryByText('Prílohu sa nepodarilo otvoriť.')).toBeNull();

    await act(() => {
      shares.releases[0]?.();
    });

    await waitFor(() => {
      expect(openButtonState('zmluva.pdf')).toMatchObject({ busy: false });
    });
    expect(filesInCache()).toHaveLength(1);
  });
});
