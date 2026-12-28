// TensorPass's free answers on a site with its site key, the gateway played: a visitor signed in to nothing gets
// the free answers with the count left under each, then the invitation to sign in, TensorPass first; a page opened
// later shows the invitation at once; free answers that end in the middle of an answer show the invitation alone,
// and the answer ends once the visitor signs in; a site without a key keeps the connection step; a browser a program
// drives gets no free answer; and a TensorPass account whose week of free answers is used gets the plans.

import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { asVisitorBrowser, CORS, playFreeAnswers, playGateway, signedIn, SITE_KEY } from './playedGateway.ts';
import type { PlayedAnswer, PlayedRequest } from './playedGateway.ts';

// A desktop Chrome's user agent, in place of the headless one Playwright's Chromium gives.
const CHROME = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) '
  + 'Chrome/143.0.0.0 Safari/537.36';
const SHOTS = process.env.FREE_SHOTS;

async function ask(page: Page, question: string) {
  await page.getByRole('textbox', { name: 'Ask a question' }).fill(question);
  await page.getByRole('button', { name: 'Send' }).click();
}

async function shot(page: Page, name: string) {
  if (SHOTS) {
    await page.locator('.aic-module').first().screenshot({ path: `${SHOTS}/${name}.png`, animations: 'disabled' });
  }
}

// The three answers, each with the count left under it, the last one with none.
async function useTheFreeAnswers(page: Page) {
  await ask(page, 'A calm book');
  await expect(page.locator('.aic-answer')).toHaveText('Try Piranesi.');
  await expect(page.locator('.aic-free-left')).toHaveText('2 free answers left on this site');
  await shot(page, 'left');
  await ask(page, 'Another one');
  await expect(page.locator('.aic-free-left')).toHaveText('1 free answer left on this site');
  await ask(page, 'And a last one');
  await expect(page.locator('.aic-answer')).toHaveCount(3);
  await expect(page.locator('.aic-free-left')).toHaveCount(0);
}

test.describe('a visitor signed in to nothing', () => {
  test.use({ userAgent: CHROME });

  test('gets the free answers with the count left, then the invitation to sign in, TensorPass first', async ({
    page, context,
  }) => {
    await playFreeAnswers(context, { left: 3 });
    await asVisitorBrowser(page);
    await page.goto(`/?module=inline&siteKey=${SITE_KEY}`);
    await expect(page.locator('.aic-free-intro')).toHaveText(
      'This site answers your first few questions for free, with no sign in. Free AI models write the answers, and '
      + 'their providers may use your question for training.');
    await shot(page, 'empty');
    await useTheFreeAnswers(page);

    const invitation = page.locator('.aic-invite');
    await expect(invitation).toContainText('Keep the conversation going');
    await expect(invitation.locator('button, a').first()).toHaveText('Continue with TensorPass');
    await expect(invitation.getByRole('button', { name: 'Sign in with OpenRouter' })).toBeVisible();
    await shot(page, 'invitation');

    await ask(page, 'One more');
    await expect(page.locator('.aic-question')).toHaveCount(4);
    await expect(page.locator('.aic-invite')).toHaveCount(1);
    await expect(page.locator('.aic-answer')).toHaveCount(3);
    await shot(page, 'invitation-pending');
  });

  test('a page opened after the free answers ended shows the invitation under the question at once', async ({
    page, context,
  }) => {
    const free = { left: 0, calls: [] as string[] };
    await playFreeAnswers(context, free);
    await asVisitorBrowser(page);
    await page.goto(`/?module=inline&siteKey=${SITE_KEY}`);
    await ask(page, 'A calm book');
    await expect(page.locator('.aic-invite')).toContainText('You have used the free answers of this site.');
    await expect(page.locator('.aic-question')).toHaveCount(1);
    await expect(page.locator('.aic-error')).toHaveCount(0);

    free.calls.length = 0;
    await page.reload();
    await ask(page, 'A calm book');
    await expect(page.locator('.aic-invite')).toBeVisible();
    expect(free.calls).toEqual([]);
  });

  test('free answers paused for the day say so in the invitation', async ({ page, context }) => {
    await playFreeAnswers(context, { left: 3, busy: true });
    await asVisitorBrowser(page);
    await page.goto(`/?module=inline&siteKey=${SITE_KEY}`);
    await ask(page, 'A calm book');
    await expect(page.locator('.aic-invite')).toContainText('Free answers are paused on this site for today.');
  });

  test('a site the gateway gives no free answers to gets the invitation, and never the promise', async ({
    page, context,
  }) => {
    await playFreeAnswers(context, { left: 3, refused: true });
    await asVisitorBrowser(page);
    await page.goto(`/?module=inline&siteKey=${SITE_KEY}`);
    const invitation = page.locator('.aic-invite');
    await expect(invitation).toContainText('Sign in to ask your first question');
    await expect(invitation).toContainText('This site does not give free answers right now.');
    await expect(page.locator('.aic-free-intro')).toHaveCount(0);
    await shot(page, 'refused');
  });

});

test.describe('the gateway answering late', () => {
  test.use({ userAgent: CHROME });

  // The empty conversation promises nothing before the gateway confirmed the free answers, and it must not move when
  // the answer lands, nor let a question go out before the line that names the training is on the screen (#984).
  test('the line is on the screen before a question can go out, and the questions under it do not jump', async ({
    page, context,
  }) => {
    await playFreeAnswers(context, { left: 3, delay: 2000 });
    await asVisitorBrowser(page);
    await page.goto(`/?module=inline&siteKey=${SITE_KEY}`);
    const field = page.getByRole('textbox', { name: 'Ask a question' });
    const send = page.getByRole('button', { name: 'Send' });
    await field.fill('A calm book');
    // The ask is out: no card, no promise, and Send is held, so the question cannot go out before the line does.
    await expect(send).toBeDisabled();
    await expect(page.locator('.aic-connect-card')).toHaveCount(0);
    await expect(page.locator('.aic-answer')).toHaveCount(0);
    const suggestions = page.locator('.aic-suggestions');
    const before = await suggestions.evaluate((el) => Math.round(el.getBoundingClientRect().top));
    await expect(page.locator('.aic-free-intro')).toBeVisible();
    const after = await suggestions.evaluate((el) => Math.round(el.getBoundingClientRect().top));
    expect(after).toBe(before);
    await expect(send).toBeEnabled();
    await send.click();
    await expect(page.locator('.aic-answer')).toHaveText('Try Piranesi.');
  });

  // The title of the invitation names the visitor's first question only while they have not been answered on the page.
  test('the invitation keeps the title of a visitor who was answered before the second question', async ({
    page, context,
  }) => {
    const free = { left: 3 };
    await playFreeAnswers(context, free);
    await asVisitorBrowser(page);
    await page.goto(`/?module=inline&siteKey=${SITE_KEY}`);
    await expect(page.locator('.aic-free-intro')).toBeVisible();
    await ask(page, 'A calm book');
    await expect(page.locator('.aic-answer')).toHaveText('Try Piranesi.');
    // The gateway refuses the second question, as it does when the answers are busy.
    free.left = 0;
    Object.assign(free, { busy: true });
    await ask(page, 'Another one');
    const invitation = page.locator('.aic-invite');
    await expect(invitation).toBeVisible();
    await expect(invitation.locator('.aic-invite-title')).toHaveText('Keep the conversation going');
  });
});

test.describe('a free question before the gateway answered', () => {
  test.use({ userAgent: CHROME });

  // Every way a free question goes out waits for the line that says what the free answers are, and that the visitor's
  // question may train a model (#984): the box and the suggested questions. A gateway whose ask failed holds nothing,
  // so the question goes out as it does without the ask, and the gateway's own answer to it decides.
  test('a suggested question picked before the line waits for it, then asks', async ({
    page, context,
  }) => {
    await playFreeAnswers(context, { left: 3, delay: 2000 });
    await asVisitorBrowser(page);
    await page.goto(`/?module=inline&siteKey=${SITE_KEY}`);
    const suggestion = page.locator('.aic-suggestion').first();
    await suggestion.click();
    await expect(page.locator('.aic-question')).toHaveCount(0);
    await expect(page.locator('.aic-free-intro')).toBeVisible();
    await page.locator('.aic-suggestion').first().click();
    await expect(page.locator('.aic-question')).toHaveText([/A calm book for tonight$/]);
    await expect(page.locator('.aic-answer')).toHaveText('Try Piranesi.');
  });

  test('a gateway that cannot answer the ask lets the question go, and its own refusal is what the visitor reads',
    async ({ page, context }) => {
      const free = { left: 3, challengeFails: true };
      await playFreeAnswers(context, free);
      await asVisitorBrowser(page);
      await page.goto(`/?module=inline&siteKey=${SITE_KEY}`);
      // The ask failed: the connection step shows, and it holds nothing, so the question the visitor typed goes out.
      await expect(page.locator('.aic-connect-card')).toBeVisible();
      const send = page.getByRole('button', { name: 'Send' });
      await expect(send).toBeEnabled();
      await page.getByRole('textbox', { name: 'Ask a question' }).fill('A calm book');
      await send.click();
      // The gateway's own answer to the question is what the visitor reads, as it is on a page without the ask.
      await expect(page.locator('.aic-question')).toHaveText([/A calm book$/]);
      await expect(page.locator('.aic-error')).toContainText('TensorPass is not answering right now.');
      await expect(page.locator('.aic-error').getByRole('button')).toHaveText(['Try again']);
      // The gateway answers again, and the next question is answered.
      free.challengeFails = false;
      await page.getByRole('textbox', { name: 'Ask a question' }).fill('Another one');
      await send.click();
      await expect(page.locator('.aic-answer')).toHaveText('Try Piranesi.');
    });

  test('the title a reloaded page shows under a refused second question is the visitor who asked before', async ({
    page, context,
  }) => {
    const free = { left: 3 };
    await playFreeAnswers(context, free);
    await asVisitorBrowser(page);
    await page.goto(`/?module=inline&siteKey=${SITE_KEY}`);
    await expect(page.locator('.aic-free-intro')).toBeVisible();
    await ask(page, 'A calm book');
    await expect(page.locator('.aic-answer')).toHaveText('Try Piranesi.');
    // The next page of the site keeps the conversation, and the gateway refuses the second question there.
    free.left = 0;
    Object.assign(free, { busy: true });
    await page.reload();
    await ask(page, 'Another one');
    const invitation = page.locator('.aic-invite');
    await expect(invitation).toBeVisible();
    await expect(invitation.locator('.aic-invite-title')).toHaveText('Keep the conversation going');
  });
});

test.describe('a visitor whose conversation came back', () => {
  test.use({ userAgent: CHROME });

  // A chat with a question in it asks the next one: the hold is for the line the page has not shown yet, not for a
  // visitor who already asked and came back to their conversation (#984).
  test('a visitor whose conversation came back asks a second question after a reload', async ({ page, context }) => {
    await playFreeAnswers(context, { left: 3 });
    await asVisitorBrowser(page);
    await page.goto(`/?module=inline&siteKey=${SITE_KEY}`);
    await expect(page.locator('.aic-free-intro')).toBeVisible();
    await ask(page, 'A calm book');
    await expect(page.locator('.aic-answer')).toHaveText('Try Piranesi.');
    // The count the answer brought is kept for the next page, and with it the fact that a question was answered here.
    await expect(page.locator('.aic-free-left')).toHaveText('2 free answers left on this site');
    // The next page of the site, once its wallet check is over.
    await page.reload();
    await page.waitForTimeout(1500);
    await expect(page.locator('.aic-question')).toHaveText([/A calm book$/]);
    // The next question is the visitor's to ask, as on main: the box takes it and Send is theirs.
    await page.getByRole('textbox', { name: 'Ask a question' }).fill('Another one');
    await expect(page.getByRole('button', { name: 'Send' })).toBeEnabled();
    await page.getByRole('button', { name: 'Send' }).click();
    await expect(page.locator('.aic-answer')).toHaveCount(2);
  });
});

test.describe('a visitor whose free answers end in the middle of an answer', () => {
  test.use({ userAgent: CHROME });

  // The last free answer goes to the step that asks for the tool, and the gateway refuses the step that brings its
  // result, as an answer on tensorpass.app met it on 22 December 2026.
  test('free answers that end after a tool ran show the invitation alone, and the answer ends once signed in', async ({
    page, context,
  }) => {
    // The role of the last message of each request the model answered: the free answer's first step, then the
    // step that the sign in continues, with the tool's result.
    const asked: string[] = [];
    const search = { id: 's1', name: 'search_books', arguments: { mood: 'calm' } };
    const script = (request: PlayedRequest): PlayedAnswer => {
      const last = request.messages.at(-1)?.role ?? '';
      asked.push(last);
      return last === 'tool' ? 'Try Piranesi.' : { calls: [search] };
    };
    await playGateway(context, { active: true, script, signIn: true });
    await playFreeAnswers(context, { left: 1, script });
    await asVisitorBrowser(page);
    await page.goto(`/?module=inline&siteKey=${SITE_KEY}`);
    await ask(page, 'A calm book');
    await expect(page.locator('.aic-invite')).toContainText('You have used the free answers of this site.');
    await shot(page, 'ended-after-tool');
    await expect(page.locator('.aic-invite')).toHaveCount(1);
    await expect(page.locator('.aic-error')).toHaveCount(0);

    const popup = page.waitForEvent('popup');
    await page.locator('.aic-invite').getByRole('button', { name: 'Continue with TensorPass' }).click();
    await (await popup).waitForEvent('close');
    await expect(page.locator('.aic-answer')).toHaveText('Try Piranesi.');
    await shot(page, 'ended-after-tool-signed-in');
    await expect(page.locator('.aic-question')).toHaveCount(1);
    await expect(page.locator('.aic-invite')).toHaveCount(0);
    await expect(page.locator('.aic-error')).toHaveCount(0);
    expect(asked).toEqual(['user', 'tool']);
  });
});

test.describe('a visitor signed in to nothing, in another language or on a site without a key', () => {
  test.use({ userAgent: CHROME });

  test('the invitation reads in Hebrew from right to left', async ({ page, context }) => {
    await playFreeAnswers(context, { left: 0 });
    await asVisitorBrowser(page);
    await page.goto(`/?module=inline&siteKey=${SITE_KEY}&lang=he&theme=dark`);
    await page.getByRole('textbox').first().fill('ספר רגוע');
    await page.keyboard.press('Enter');
    await expect(page.locator('.aic-invite')).toContainText('המשיכו עם TensorPass');
    await shot(page, 'invitation-he');
  });

  test('a site without a site key keeps the connection step', async ({ page, context }) => {
    const free = { left: 3, calls: [] as string[] };
    await playFreeAnswers(context, free);
    await asVisitorBrowser(page);
    await page.goto('/?module=inline');
    await expect(page.locator('.aic-free-intro')).toHaveCount(0);
    await ask(page, 'A calm book');
    await expect(page.locator('.aic-answer')).toHaveCount(0);
    await expect(page.locator('.aic-invite')).toHaveCount(0);
    expect(free.calls).toEqual([]);
  });
});

test.describe('a script on the page', () => {
  test.use({ userAgent: CHROME });

  test('that fills the field and sends with no key, paste, tap or click of a person gets no free answer', async ({
    page, context,
  }) => {
    const free = { left: 3, calls: [] as string[] };
    await playFreeAnswers(context, free);
    await asVisitorBrowser(page);
    await page.goto(`/?module=inline&siteKey=${SITE_KEY}`);
    await expect(page.locator('.aic-free-intro')).toBeVisible();
    await page.evaluate(() => {
      const field = document.querySelector<HTMLTextAreaElement>('textarea')!;
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(field, 'A calm book');
      field.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await page.evaluate(() => document.querySelector<HTMLButtonElement>('button[aria-label="Send"]')!.click());
    await expect(page.locator('.aic-question')).toContainText('A calm book');
    await expect(page.locator('.aic-invite')).toContainText('This site does not give free answers right now.');
    await expect(page.locator('.aic-question')).toHaveCount(1);
    await expect(page.locator('.aic-answer')).toHaveCount(0);
    expect(free.calls).not.toContain('/_plan/free/chat');
    expect(await page.evaluate(() => localStorage.getItem('aiconnect:free-answers'))).toBeNull();
  });
});

test('a browser a program drives gets no free answer', async ({ page, context }) => {
  const free = { left: 3, calls: [] as string[] };
  await playFreeAnswers(context, free);
  await page.goto(`/?module=inline&siteKey=${SITE_KEY}`);
  await expect(page.locator('.aic-free-intro')).toHaveCount(0);
  await ask(page, 'A calm book');
  await expect(page.locator('.aic-answer')).toHaveCount(0);
  expect(free.calls).toEqual([]);
});

test('a TensorPass account whose week of free answers is used gets the plans', async ({ page, context }) => {
  await playGateway(context, { active: false });
  await context.route('https://plan.tensorpass.app/v1/chat/completions', (route) => (
    route.request().method() === 'OPTIONS' ? route.fulfill({ status: 204, headers: CORS })
      : route.fulfill({ status: 402, headers: CORS, json: { error: { type: 'plan_error', code: 'plan_free_week_used',
        message: 'The free answers of this week are used.' } } })));
  await signedIn(page);
  await page.goto(`/?module=inline&siteKey=${SITE_KEY}`);
  await ask(page, 'A calm book');
  const offer = page.locator('.aic-plan-offer');
  await expect(offer).toContainText('You have used this week\'s free answers');
  await expect(page.locator('.aic-error')).toHaveCount(0);
});
