import { MailClientError } from '@relay/client';
import { createDemoMailClient } from '@relay/client/demo';
import type { MailPageResult } from '@relay/mobile-core';
import type { Message } from '@relay/shared';
import { fireEvent, screen } from '@testing-library/react-native';
import { type ReactElement, useState } from 'react';
import { Pressable, Text } from 'react-native';
import { lastMessageOf, NEWSLETTER_SUBJECT } from '../../../../test/support/demo-threads';
import { queuedMailPages } from '../../../../test/support/queued-mail-pages';
import { RecordingUrlOpener } from '../../../../test/support/recording-url-opener';
import { renderWithClient, testServices } from '../../../../test/support/render-app';
import { MessageBody } from '../MessageBody';

const OFFLINE = 'Táto správa nie je uložená offline. Zobrazí sa, keď budeš online.';
const GONE = 'Správu sa nepodarilo načítať zo servera.';
const FAILED = 'Formátovanú správu sa nepodarilo bezpečne zobraziť.';
const EMPTY = 'Táto správa nemá žiadny text.';
const TOO_LARGE = 'Správa je príliš veľká na zobrazenie v telefóne.';

const Reopenable = ({ children }: { readonly children: ReactElement }) => {
  const [open, setOpen] = useState(true);
  return (
    <>
      <Pressable
        accessibilityRole="button"
        onPress={() => {
          setOpen((value) => !value);
        }}
      >
        <Text>Prepnúť správu</Text>
      </Pressable>
      {open ? children : null}
    </>
  );
};

const renderBody = async (
  results: readonly (MailPageResult | Error)[],
  patch: Partial<Message> = {},
): Promise<Message | undefined> => {
  const client = createDemoMailClient();
  const message = await lastMessageOf(client, NEWSLETTER_SUBJECT);
  expect(message).toBeDefined();
  if (message === undefined) {
    return undefined;
  }
  const shown = { ...message, ...patch };
  const body = (
    <Reopenable>
      <MessageBody message={shown} />
    </Reopenable>
  );
  await renderWithClient(client, body, {
    ...testServices(client),
    pages: queuedMailPages(results),
    urls: new RecordingUrlOpener(),
  });
  return shown;
};

describe('MessageBody', () => {
  it('shows the text body when the page is empty', async () => {
    await renderBody([{ status: 'empty', textBody: 'Text z tela správy.' }]);

    expect(await screen.findByText('Text z tela správy.')).toBeTruthy();
    expect(screen.queryByText(EMPTY)).toBeNull();
    expect(screen.queryByText(FAILED)).toBeNull();
  });

  it('says the message has no text when the body and snippet are blank', async () => {
    await renderBody([{ status: 'empty', textBody: '  ' }], { snippet: '' });

    expect(await screen.findByText(EMPTY)).toBeTruthy();
  });

  it('shows the failed notice with the text body', async () => {
    await renderBody([{ status: 'failed', textBody: 'Záložný text.' }]);

    expect(await screen.findByText(FAILED)).toBeTruthy();
    expect(screen.getByText('Záložný text.')).toBeTruthy();
  });

  it('shows the offline notice with the snippet', async () => {
    const message = await renderBody([{ status: 'offline' }], { snippet: 'Krátky úryvok.' });

    expect(await screen.findByText(OFFLINE)).toBeTruthy();
    expect(screen.getByText(message?.snippet ?? '')).toBeTruthy();
  });

  it('shows the gone notice', async () => {
    await renderBody([{ status: 'gone' }], { snippet: 'Úryvok zmazanej správy.' });

    expect(await screen.findByText(GONE)).toBeTruthy();
    expect(screen.getByText('Úryvok zmazanej správy.')).toBeTruthy();
  });

  it('shows the too large notice with the snippet and no retry', async () => {
    await renderBody([{ status: 'too_large' }], { snippet: 'Úryvok veľkej správy.' });

    expect(await screen.findByText(TOO_LARGE)).toBeTruthy();
    expect(screen.getByText('Úryvok veľkej správy.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Skúsiť znova' })).toBeNull();
  });

  it('asks again for a too large message when it is opened again', async () => {
    await renderBody([{ status: 'too_large' }, { status: 'empty', textBody: 'Teraz sa zmestí.' }]);
    const toggle = () => fireEvent.press(screen.getByRole('button', { name: 'Prepnúť správu' }));

    expect(await screen.findByText(TOO_LARGE)).toBeTruthy();
    await toggle();
    await toggle();

    expect(await screen.findByText('Teraz sa zmestí.')).toBeTruthy();
    expect(screen.queryByText(TOO_LARGE)).toBeNull();
  });

  it('retries an offline message', async () => {
    await renderBody([{ status: 'offline' }, { status: 'empty', textBody: 'Už je tu.' }]);

    expect(await screen.findByText(OFFLINE)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Skúsiť znova' }));

    expect(await screen.findByText('Už je tu.')).toBeTruthy();
    expect(screen.queryByText(OFFLINE)).toBeNull();
  });

  it('retries a message the server did not return', async () => {
    await renderBody([{ status: 'gone' }, { status: 'empty', textBody: 'Predsa sa našla.' }]);

    expect(await screen.findByText(GONE)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Skúsiť znova' }));

    expect(await screen.findByText('Predsa sa našla.')).toBeTruthy();
  });

  it('offers a retry when the page cannot be loaded', async () => {
    await renderBody([
      new MailClientError({ code: 'internal', message: 'Jadro aplikácie nebeží.' }),
      { status: 'empty', textBody: 'Konečne text.' },
    ]);

    expect(await screen.findByText('Jadro aplikácie nebeží.')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Skúsiť znova' }));

    expect(await screen.findByText('Konečne text.')).toBeTruthy();
  });
});
