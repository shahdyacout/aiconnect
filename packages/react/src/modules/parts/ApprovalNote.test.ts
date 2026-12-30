// The note of a call that waits for the visitor while the chat is closed: it names the call as the card does, opens the
// chat on one button, says a call was not answered in time until the visitor opens the chat, and shows nothing while
// the chat is open, for a call that runs, for a call whose answer stopped and for a call that expired before the note
// drew.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { transformSync } from 'esbuild';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { ChatTurn, ToolActivity } from '../../useAiChat.ts';

registerHooks({
  load(url, context, nextLoad) {
    if (!url.endsWith('.tsx')) {
      return nextLoad(url, context);
    }
    const source = readFileSync(fileURLToPath(url), 'utf8');
    const { code } = transformSync(source, { loader: 'tsx', jsx: 'automatic', format: 'esm' });
    return { format: 'module', source: code, shortCircuit: true };
  },
});

const { PartsProvider } = await import('./PartsProvider.tsx');
const { ApprovalNote, noteShown, seenWith } = await import('./ApprovalNote.tsx');

const decide = () => undefined;
const call = (id: string) => ({ id, name: 'place_order', arguments: { title: 'Piranesi' } });
const waiting = (id = 'o1', extra: Partial<ToolActivity> = {}): ToolActivity =>
  ({ call: call(id), result: null, approval: { status: 'pending' }, decide, ...extra });
const expired = (id = 'o1'): ToolActivity => ({ call: call(id), result: null, approval: { status: 'expired' } });

const turn = (...tools: ToolActivity[]): ChatTurn => ({ question: 'Order Piranesi', answer: '', tools });

const NOBODY = new Set<string>();

// The note's words, with the markup of the part it stands in taken out, and its markup for the assertions on it.
function draw(chat: { busy: boolean; turns: ChatTurn[] }, options: Record<string, unknown> = {}) {
  const html = renderToStaticMarkup(createElement(PartsProvider, {
    locale: options.locale as 'ar' | undefined,
    children: createElement(ApprovalNote, {
      chat, open: false, onOpen: () => undefined, place: 'popup', ...options,
    }),
  }));
  return { html, said: html.replaceAll(/<[^>]*>/g, '') };
}

test('a call that waits is named as its card names it, with the button that opens the chat', () => {
  const chat = { busy: true, turns: [turn(waiting())] };
  assert.deepEqual(noteShown(chat, NOBODY), { state: 'waiting', activity: waiting() });
  const { html, said } = draw(chat, { labels: { place_order: 'Order a book' } });
  assert.equal(said, 'Waiting for youOrder a bookOpen the chat');
  assert.match(html, /<div class="aic-waiting" data-state="waiting" data-place="popup" dir="ltr">/);
  assert.match(html, /<button type="button" class="aic-waiting-open">Open the chat<\/button>/);
});

test('a tool the site gives no name for shows no second line', () => {
  const chat = { busy: true, turns: [turn(waiting())] };
  const { said } = draw(chat);
  assert.equal(said, 'Waiting for youOpen the chat');
  assert.doesNotMatch(said, /place_order/);
  // The title its server gives it names it, as the card does.
  const titled = waiting('o1', { approval: { status: 'pending', title: 'Order a book' } });
  assert.equal(draw({ busy: true, turns: [turn(titled)] }).said, 'Waiting for youOrder a bookOpen the chat');
});

test('a call that was not answered in time says so until the visitor opens the chat', () => {
  const chat = { busy: false, turns: [turn(expired())] };
  assert.deepEqual(noteShown(chat, NOBODY), { state: 'expired', activity: expired() });
  const { html, said } = draw(chat, { place: 'corner', labels: { place_order: 'Order a book' } });
  assert.equal(said, 'Not answered in timeOrder a bookOpen the chat');
  assert.match(html, /data-state="expired" data-place="corner"/);
  // A call the visitor has seen since, or one that waits, is not an expiry to report.
  assert.equal(noteShown(chat, new Set(['o1'])), null);
  assert.equal(noteShown({ busy: true, turns: [turn(waiting(), expired('o2'))] }, NOBODY)?.state, 'waiting');
});

test('an expiry a conversation the page took back holds is no news', () => {
  const { said } = draw({ busy: false, turns: [turn(expired())] }, { restored: true });
  assert.equal(said, '');
  assert.equal(draw({ busy: false, turns: [turn(expired())] }).said, 'Not answered in timeOpen the chat');
});

test('the note shows nothing while the chat is open', () => {
  const chat = { busy: true, turns: [turn(waiting())] };
  assert.equal(draw(chat, { open: true }).said, '');
  assert.equal(draw({ busy: false, turns: [turn(expired())] }, { open: true }).said, '');
});

test('a call whose answer stopped, a settled call and a call that runs say nothing', () => {
  assert.equal(noteShown({ busy: false, turns: [turn(waiting())] }, NOBODY), null);
  assert.equal(noteShown({ busy: true, turns: [turn({ call: call('o1'), result: 'sent' })] }, NOBODY), null);
  const declined = waiting('o1', { approval: { status: 'declined' } });
  assert.equal(noteShown({ busy: false, turns: [turn(declined)] }, NOBODY), null);
  assert.equal(noteShown({ busy: true, turns: [] }, NOBODY), null);
});

test('the first call that waits is named, and the note counts no others', () => {
  const chat = { busy: true, turns: [turn(waiting('o1'), waiting('o2'))] };
  assert.equal(noteShown(chat, NOBODY)?.activity.call.id, 'o1');
  assert.equal(draw(chat).said, 'Waiting for youOpen the chat');
});

test('seenWith holds every expiry of the turn and gives back the set it was given once it holds them', () => {
  const chat = { busy: false, turns: [turn(expired('o1'), expired('o2'))] };
  const once = seenWith(NOBODY, chat);
  assert.deepEqual([...once].sort(), ['o1', 'o2']);
  assert.equal(seenWith(once, chat), once);
});

test('the note reads from the right on a page that does', () => {
  const { html } = draw({ busy: true, turns: [turn(waiting())] }, { locale: 'ar' });
  assert.match(html, /<div class="aic-waiting" data-state="waiting" data-place="popup" dir="rtl">/);
  assert.match(html.replaceAll(/<[^>]*>/g, ''), /بانتظار ردك/);
});
