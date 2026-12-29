import assert from 'node:assert/strict';
import { askBar, assertBarInWindow, assertQuestionReady, quoteChips } from '../app/ask-bar';
import { closeThread, isThreadOpen, openThread } from '../app/thread-view';
import { resizeWindow } from '../app/window-size';
import { STUB_ANSWER } from '../ai/stub-ai-cli';
import { takeThemed } from '../capture/themed-shots';
import {
  HIDDEN_TEXTS,
  HTML_ORDER,
  HTML_PASSAGE,
  HTML_SECOND,
  HTML_SUBJECT,
  PLAIN_PASSAGE,
  PLAIN_SUBJECT,
  STOLEN_TITLE,
} from './marked-mails';
import { assertUntrusted, promptOf, quotingPrompts } from './prompt-checks';
import type { SelectionContext } from './selection-context';
import { takeMarked } from './marked-shots';
import { holdMark, inHtmlMail, inTextMail, mark } from './text-marking';

const SMALL = { width: 960, height: 600 };
const LARGE = { width: 1440, height: 900 };

const copied = ({ app }: SelectionContext): Promise<string> =>
  app.electron.evaluate(({ clipboard }) => clipboard.readText());

export const markHtmlMail = async (context: SelectionContext): Promise<void> => {
  const { check, page } = context;
  await check.attempt('the button waits for the end of the marking', async () => {
    await openThread(page, HTML_SUBJECT);
    const release = await holdMark(page, inHtmlMail(HTML_PASSAGE));
    assert.equal(await askBar(page).count(), 0);
    await release();
    await assertBarInWindow(page);
  });
  await check.attempt('the marked text can be copied as before', async () => {
    await page.keyboard.press('Control+c');
    assert.equal(await copied(context), HTML_PASSAGE);
    assert.equal(await askBar(page).count(), 1);
  });
  await check.attempt('the button shows in both themes', async () => {
    await takeMarked(context, 'html mail marked', inHtmlMail(HTML_PASSAGE));
  });
  await check.attempt('Escape hides the button and keeps the mail open', async () => {
    assert.equal(await askBar(page).count(), 1);
    await page.keyboard.press('Escape');
    await askBar(page).waitFor({ state: 'detached' });
    assert.equal(await isThreadOpen(page), true);
  });
  await check.attempt('a click elsewhere hides the button', async () => {
    await mark(page, inHtmlMail(HTML_PASSAGE));
    await askBar(page).waitFor();
    await page.locator('#thread .t-h1').click();
    await askBar(page).waitFor({ state: 'detached' });
  });
  await check.attempt('the frame stays isolated and runs no script', async () => {
    const frame = page.locator('.html-mail iframe');
    assert.doesNotMatch((await frame.getAttribute('sandbox')) ?? 'allow-scripts', /allow-scripts/);
    assert.match((await frame.getAttribute('srcdoc')) ?? '', /script-src 'none'/);
    assert.notEqual(await page.title(), STOLEN_TITLE);
  });
  assert.deepEqual(await quotingPrompts(context), []);
};

export const askAboutHtmlMail = async (context: SelectionContext): Promise<void> => {
  const { check, page } = context;
  await check.attempt('several quotes are attached and one is removed', async () => {
    await mark(page, inHtmlMail(HTML_PASSAGE));
    await page.keyboard.press('q');
    await assertQuestionReady(page);
    await mark(page, inHtmlMail(HTML_SECOND));
    await askBar(page).getByRole('button').click();
    await assertQuestionReady(page);
    await mark(page, inHtmlMail(HTML_ORDER));
    await askBar(page).getByRole('button').click();
    assert.deepEqual(await quoteChips(page).allInnerTexts(), [
      HTML_PASSAGE,
      HTML_SECOND,
      HTML_ORDER,
    ]);
    await page.getByRole('button', { name: `Odstrániť citáciu: ${HTML_SECOND}` }).click();
    assert.deepEqual(await quoteChips(page).allInnerTexts(), [HTML_PASSAGE, HTML_ORDER]);
    await takeThemed(context, 'html mail quotes');
  });
  await check.attempt('nothing goes to the AI before the question', async () => {
    assert.deepEqual(await quotingPrompts(context), []);
  });
  await check.attempt('the question carries the quotes and their source', async () => {
    const prompt = await promptOf(context, 'Dokedy platí cena?');
    [HTML_PASSAGE, HTML_ORDER, HTML_SUBJECT, 'Dobrý deň', '2027 pri odbere'].forEach((text) => {
      assertUntrusted(prompt, text);
    });
    assert.deepEqual(
      HIDDEN_TEXTS.filter((text) => prompt.includes(text)),
      [],
    );
    await page.locator('.ans-text', { hasText: STUB_ANSWER }).first().waitFor();
    assert.equal(await quoteChips(page).count(), 0);
    await takeThemed(context, 'html mail answer');
  });
};

export const markInSmallWindow = async (context: SelectionContext): Promise<void> => {
  const { app, check, page } = context;
  await resizeWindow(app.electron, page, SMALL);
  await check.attempt('the button fits into the smallest window', async () => {
    await takeMarked(context, 'html mail marked 960', inHtmlMail(HTML_PASSAGE));
    await page.keyboard.press('q');
    await assertQuestionReady(page);
    await takeThemed(context, 'html mail quote 960');
    await page.getByRole('button', { name: `Odstrániť citáciu: ${HTML_PASSAGE}` }).click();
  });
  await resizeWindow(app.electron, page, LARGE);
};

export const markTextMail = async (context: SelectionContext): Promise<void> => {
  const { check, page } = context;
  await check.attempt('a plain mail works the same way', async () => {
    await page.locator('#thread .t-h1').click();
    await closeThread(page);
    await openThread(page, PLAIN_SUBJECT);
    await takeMarked(context, 'plain mail marked', inTextMail(PLAIN_PASSAGE));
    await page.keyboard.press('q');
    await assertQuestionReady(page);
    assert.deepEqual(await quoteChips(page).allInnerTexts(), [PLAIN_PASSAGE]);
    const prompt = await promptOf(context, 'Komu mám dať vedieť?');
    assertUntrusted(prompt, PLAIN_PASSAGE);
  });
};
